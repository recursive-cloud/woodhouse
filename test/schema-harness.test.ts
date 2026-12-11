import { describe, expect, it } from "vitest";
import {
  collectParameterFragments,
  isSchemaNode,
  parameterFragment,
  ruleTypeName,
  schemaDocument,
  schemaNodes,
  schemaProperty,
} from "../features/config/schema-harness.js";

describe("isSchemaNode", () => {
  it("accepts plain objects, including empty ones", () => {
    expect(isSchemaNode({})).toBe(true);
    expect(isSchemaNode({ type: "object" })).toBe(true);
  });

  it("rejects null, arrays and primitives", () => {
    expect(isSchemaNode(null)).toBe(false);
    expect(isSchemaNode([])).toBe(false);
    expect(isSchemaNode(undefined)).toBe(false);
    expect(isSchemaNode("object")).toBe(false);
    expect(isSchemaNode(0)).toBe(false);
  });
});

describe("schemaProperty", () => {
  it("returns the shared document when no path is given", () => {
    expect(schemaProperty()).toBe(schemaDocument);
  });

  it("walks through properties to a top-level section", () => {
    const gatekeeper = schemaProperty("gatekeeper");
    expect(gatekeeper.type).toBe("object");
    expect(gatekeeper.additionalProperties).toBe(false);
  });

  it("walks through a structural key as well as properties", () => {
    const enabled = schemaProperty("gatekeeper", "properties", "enabled");
    expect(enabled.type).toBe("boolean");
    expect(enabled.default).toBe(true);
  });

  it("throws with the full path when a node is missing", () => {
    expect(() => schemaProperty("gatekeeper", "nope")).toThrow(
      "The committed schema has no gatekeeper.nope node.",
    );
  });

  it("throws when the path ends on a scalar leaf", () => {
    expect(() => schemaProperty("gatekeeper", "properties", "enabled", "type")).toThrow(
      "The committed schema has no gatekeeper.properties.enabled.type node.",
    );
  });
});

describe("ruleTypeName", () => {
  it("reads a string const", () => {
    expect(ruleTypeName({ const: "pull_request" })).toBe("pull_request");
  });

  it("reads a single-value string enum", () => {
    expect(ruleTypeName({ enum: ["required_linear_history"] })).toBe("required_linear_history");
  });

  it("ignores non-string and multi-value discriminators", () => {
    expect(ruleTypeName({ const: 7 })).toBeUndefined();
    expect(ruleTypeName({ enum: [7] })).toBeUndefined();
    expect(ruleTypeName({ enum: ["branch", "tag"] })).toBeUndefined();
  });

  it("returns undefined when there is no discriminator node", () => {
    expect(ruleTypeName(undefined)).toBeUndefined();
    expect(ruleTypeName(null)).toBeUndefined();
    expect(ruleTypeName("pull_request")).toBeUndefined();
    expect(ruleTypeName({})).toBeUndefined();
  });
});

describe("parameterFragment", () => {
  const properties = { required_approving_review_count: { type: "integer" } };

  it("pairs the rule type with the parameters properties", () => {
    expect(parameterFragment({ const: "pull_request" }, { properties })).toEqual({
      ruleType: "pull_request",
      properties,
    });
  });

  it("keeps the fragment when the rule type is not a recognised discriminator", () => {
    expect(parameterFragment({ enum: ["a", "b"] }, { properties })).toEqual({
      ruleType: undefined,
      properties,
    });
  });

  it("returns undefined when the parameters node carries no properties object", () => {
    expect(parameterFragment({ const: "pull_request" }, undefined)).toBeUndefined();
    expect(parameterFragment({ const: "pull_request" }, [])).toBeUndefined();
    expect(parameterFragment({ const: "pull_request" }, {})).toBeUndefined();
    expect(parameterFragment({ const: "pull_request" }, { properties: [] })).toBeUndefined();
  });
});

describe("schemaNodes", () => {
  it("keeps only the objects in an array, in order", () => {
    const first = { a: 1 };
    const second = { b: 2 };
    expect(schemaNodes([first, null, [2], "x", second])).toEqual([first, second]);
  });

  it("returns an empty array for a non-array value", () => {
    expect(schemaNodes(undefined)).toEqual([]);
    expect(schemaNodes({ 0: {} })).toEqual([]);
  });
});

describe("collectParameterFragments", () => {
  it("collects each parameters fragment from the committed ruleset rule body", () => {
    const ruleBody = schemaProperty("rulesets", "items", "properties", "rules", "items");
    const fragments = collectParameterFragments(ruleBody);

    expect(fragments.map((fragment) => fragment.ruleType)).toEqual([
      "pull_request",
      "required_status_checks",
      "required_deployments",
      "commit_message_pattern",
    ]);
    expect(collectParameterFragments(ruleBody)[0]?.properties).toHaveProperty(
      "required_approving_review_count",
    );
  });

  it("returns no fragments for a rule body without allOf", () => {
    expect(collectParameterFragments({})).toEqual([]);
    expect(collectParameterFragments({ allOf: "not-an-array" })).toEqual([]);
  });

  it("collects a fragment from an if/then branch and skips branches without parameters", () => {
    const ruleBody = {
      allOf: [
        "not-a-node",
        {
          if: { properties: { type: { const: "pull_request" } } },
          // JSON Schema's conditional keyword; it is data, not a thenable.
          // oxlint-disable-next-line unicorn/no-thenable
          then: {
            properties: { parameters: { properties: { produced: { type: "string" } } } },
          },
        },
        {
          if: { properties: { type: { const: "no_parameters" } } },
          // oxlint-disable-next-line unicorn/no-thenable
          then: { properties: { other: {} } },
        },
      ],
    };

    expect(collectParameterFragments(ruleBody)).toEqual([
      { ruleType: "pull_request", properties: { produced: { type: "string" } } },
    ]);
  });

  it("keeps a fragment whose if branch has no type discriminator", () => {
    const ruleBody = {
      allOf: [
        {
          // oxlint-disable-next-line unicorn/no-thenable
          then: { properties: { parameters: { properties: { orphan: {} } } } },
        },
      ],
    };

    expect(collectParameterFragments(ruleBody)).toEqual([
      { ruleType: undefined, properties: { orphan: {} } },
    ]);
  });
});
