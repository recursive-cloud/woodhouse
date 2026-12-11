import { describe, expect, it } from "vitest";
import {
  curatedRuleBodies,
  curatedRuleBodySchemas,
  validateCuratedRuleBody,
} from "../src/config/schema-rulesets.js";

type CuratedResult = NonNullable<ReturnType<typeof validateCuratedRuleBody>>;

interface CuratedIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

/** Assert the body is accepted and parses back unchanged (the schemas add no defaults). */
function expectAccepted(type: string, body: unknown): void {
  const result: CuratedResult | undefined = validateCuratedRuleBody(type, body);
  if (result === undefined) throw new Error(`No curated schema for ${type}.`);
  expect(result.success, JSON.stringify(result.success ? undefined : result.error.issues)).toBe(
    true,
  );
  if (!result.success) return;
  expect(result.data).toEqual(body);
}

/** Assert the body is rejected and return its issues. */
function rejectedIssues(type: string, body: unknown): CuratedIssue[] {
  const result: CuratedResult | undefined = validateCuratedRuleBody(type, body);
  if (result === undefined) throw new Error(`No curated schema for ${type}.`);
  if (result.success) throw new Error(`Expected ${type} to reject ${JSON.stringify(body)}.`);
  return result.error.issues.map(({ path, message }) => ({ path, message }));
}

describe("curatedRuleBodies", () => {
  it("curates exactly the six documented rule types", () => {
    expect(Object.keys(curatedRuleBodySchemas).toSorted()).toEqual([
      "commit_message_pattern",
      "non_fast_forward",
      "pull_request",
      "required_deployments",
      "required_linear_history",
      "required_status_checks",
    ]);
    expect(
      curatedRuleBodies.every(({ type, schema }) => curatedRuleBodySchemas[type] === schema),
    ).toBe(true);
    expect(
      curatedRuleBodies
        .filter(({ parameters }) => parameters === undefined)
        .map(({ type }) => type)
        .toSorted(),
    ).toEqual(["non_fast_forward", "required_linear_history"]);
  });
});

describe("validateCuratedRuleBody", () => {
  it("returns undefined for a type Woodhouse does not curate", () => {
    expect(
      validateCuratedRuleBody("brand_new_thing", {
        type: "brand_new_thing",
        parameters: { whatever: { nested: true } },
      }),
    ).toBeUndefined();
    expect(Object.hasOwn(curatedRuleBodySchemas, "brand_new_thing")).toBe(false);
  });

  it("returns undefined for a prototype-named type", () => {
    expect(validateCuratedRuleBody("constructor", { type: "constructor" })).toBeUndefined();
    expect(Object.hasOwn(curatedRuleBodySchemas, "constructor")).toBe(false);
  });

  describe("pull_request", () => {
    const complete = {
      required_approving_review_count: 1,
      dismiss_stale_reviews_on_push: false,
      require_code_owner_review: false,
      require_last_push_approval: false,
      required_review_thread_resolution: false,
    };

    it("accepts the required parameters and every optional parameter", () => {
      expectAccepted("pull_request", {
        type: "pull_request",
        parameters: {
          ...complete,
          allowed_merge_methods: ["squash", "rebase"],
          dismissal_restriction: { enabled: true },
          require_extra_approval_for_unattributed_changes: true,
          required_reviewers: [
            {
              file_patterns: ["src/**"],
              minimum_approvals: 1,
              reviewer: { id: 7, type: "Team" },
            },
          ],
        },
      });
    });

    it("accepts a body that omits parameters entirely", () => {
      expectAccepted("pull_request", { type: "pull_request" });
    });

    it("accepts the review count at both documented bounds", () => {
      const atMinimum = validateCuratedRuleBody("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: 0 },
      });
      expect(atMinimum?.success).toBe(true);

      const atMaximum = validateCuratedRuleBody("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: 10 },
      });
      expect(atMaximum?.success).toBe(true);
    });

    it("rejects a missing required parameter at its path", () => {
      const { required_approving_review_count: _omitted, ...rest } = complete;
      const issues = rejectedIssues("pull_request", { type: "pull_request", parameters: rest });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_approving_review_count"]);
      expect(issues[0]?.message).toBe("Invalid input: expected number, received undefined");
    });

    it("rejects a review count above the documented maximum", () => {
      const issues = rejectedIssues("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: 11 },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_approving_review_count"]);
      expect(issues[0]?.message).toBe("Too big: expected number to be <=10");
    });

    it("rejects a review count below zero", () => {
      const issues = rejectedIssues("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: -1 },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_approving_review_count"]);
      expect(issues[0]?.message).toBe("Too small: expected number to be >=0");
    });

    it("rejects a string where the review count expects a number", () => {
      const issues = rejectedIssues("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: "one" },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_approving_review_count"]);
      expect(issues[0]?.message).toBe("Invalid input: expected number, received string");
    });

    it("rejects an unknown parameter name", () => {
      const issues = rejectedIssues("pull_request", {
        type: "pull_request",
        parameters: { ...complete, unknown_parameter_name: true },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters"]);
      expect(issues[0]?.message).toBe('Unrecognized key: "unknown_parameter_name"');
    });

    it("rejects an extra body-level key", () => {
      const issues = rejectedIssues("pull_request", { type: "pull_request", extra: 1 });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual([]);
      expect(issues[0]?.message).toBe('Unrecognized key: "extra"');
    });

    it("accepts every documented allowed-actor type", () => {
      expectAccepted("pull_request", {
        type: "pull_request",
        parameters: {
          ...complete,
          dismissal_restriction: {
            enabled: true,
            allowed_actors: [
              { id: 1, type: "User" },
              { id: 2, type: "Team" },
              { id: 3, type: "IntegrationInstallation" },
              { id: 4, type: "RepositoryRole" },
            ],
          },
        },
      });
    });

    it("rejects an allowed-actor type outside the documented enum", () => {
      const issues = rejectedIssues("pull_request", {
        type: "pull_request",
        parameters: {
          ...complete,
          dismissal_restriction: { enabled: true, allowed_actors: [{ id: 1, type: "Alien" }] },
        },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual([
        "parameters",
        "dismissal_restriction",
        "allowed_actors",
        0,
        "type",
      ]);
      expect(issues[0]?.message).toBe(
        'Invalid option: expected one of "User"|"Team"|"IntegrationInstallation"|"RepositoryRole"',
      );
    });
  });

  describe("required_status_checks", () => {
    const complete = {
      required_status_checks: [{ context: "woodhouse/white-glove" }],
      strict_required_status_checks_policy: true,
    };

    it("accepts the required parameters and every optional parameter", () => {
      expectAccepted("required_status_checks", {
        type: "required_status_checks",
        parameters: {
          required_status_checks: [{ context: "ci", integration_id: 42 }],
          strict_required_status_checks_policy: false,
          do_not_enforce_on_create: true,
        },
      });
    });

    it("accepts the minimal required body", () => {
      expectAccepted("required_status_checks", {
        type: "required_status_checks",
        parameters: complete,
      });
    });

    it("accepts a body that omits parameters entirely", () => {
      expectAccepted("required_status_checks", { type: "required_status_checks" });
    });

    it("rejects a missing required parameter at its path", () => {
      const { strict_required_status_checks_policy: _omitted, ...rest } = complete;
      const issues = rejectedIssues("required_status_checks", {
        type: "required_status_checks",
        parameters: rest,
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "strict_required_status_checks_policy"]);
      expect(issues[0]?.message).toBe("Invalid input: expected boolean, received undefined");
    });

    it("rejects a non-string check context at its nested path", () => {
      const issues = rejectedIssues("required_status_checks", {
        type: "required_status_checks",
        parameters: { ...complete, required_status_checks: [{ context: 42 }] },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_status_checks", 0, "context"]);
      expect(issues[0]?.message).toBe("Invalid input: expected string, received number");
    });

    it("rejects an extra key inside a check object", () => {
      const issues = rejectedIssues("required_status_checks", {
        type: "required_status_checks",
        parameters: {
          ...complete,
          required_status_checks: [{ context: "ci", extra: true }],
        },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_status_checks", 0]);
      expect(issues[0]?.message).toBe('Unrecognized key: "extra"');
    });
  });

  describe("required_deployments", () => {
    it("accepts a non-empty environment list", () => {
      expectAccepted("required_deployments", {
        type: "required_deployments",
        parameters: { required_deployment_environments: ["production", "staging"] },
      });
    });

    it("accepts an empty environment list, which the reference does not forbid", () => {
      expectAccepted("required_deployments", {
        type: "required_deployments",
        parameters: { required_deployment_environments: [] },
      });
    });

    it("rejects a missing required parameter at its path", () => {
      const issues = rejectedIssues("required_deployments", {
        type: "required_deployments",
        parameters: {},
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_deployment_environments"]);
      expect(issues[0]?.message).toBe("Invalid input: expected array, received undefined");
    });

    it("rejects a non-string environment at its index", () => {
      const issues = rejectedIssues("required_deployments", {
        type: "required_deployments",
        parameters: { required_deployment_environments: ["production", 7] },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "required_deployment_environments", 1]);
      expect(issues[0]?.message).toBe("Invalid input: expected string, received number");
    });
  });

  describe("required_linear_history", () => {
    it("accepts a body with no parameters key", () => {
      expectAccepted("required_linear_history", { type: "required_linear_history" });
    });

    it("rejects a parameters key, which the reference does not document", () => {
      const issues = rejectedIssues("required_linear_history", {
        type: "required_linear_history",
        parameters: {},
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual([]);
      expect(issues[0]?.message).toBe('Unrecognized key: "parameters"');
    });
  });

  describe("non_fast_forward", () => {
    it("accepts a body with no parameters key", () => {
      expectAccepted("non_fast_forward", { type: "non_fast_forward" });
    });

    it("rejects a parameters key, which the reference does not document", () => {
      const issues = rejectedIssues("non_fast_forward", {
        type: "non_fast_forward",
        parameters: {},
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual([]);
      expect(issues[0]?.message).toBe('Unrecognized key: "parameters"');
    });
  });

  describe("commit_message_pattern", () => {
    it("accepts the required parameters and every optional parameter", () => {
      expectAccepted("commit_message_pattern", {
        type: "commit_message_pattern",
        parameters: { operator: "contains", pattern: "^feat", name: "conventional", negate: true },
      });
    });

    it("accepts the minimal required body", () => {
      expectAccepted("commit_message_pattern", {
        type: "commit_message_pattern",
        parameters: { operator: "contains", pattern: "^feat" },
      });
    });

    it("accepts every documented operator", () => {
      for (const operator of ["starts_with", "ends_with", "contains", "regex"]) {
        expectAccepted("commit_message_pattern", {
          type: "commit_message_pattern",
          parameters: { operator, pattern: "^feat" },
        });
      }
    });

    it("rejects a missing pattern at its path", () => {
      const issues = rejectedIssues("commit_message_pattern", {
        type: "commit_message_pattern",
        parameters: { operator: "contains" },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "pattern"]);
      expect(issues[0]?.message).toBe("Invalid input: expected string, received undefined");
    });

    it("rejects an operator outside the documented enum", () => {
      const issues = rejectedIssues("commit_message_pattern", {
        type: "commit_message_pattern",
        parameters: { operator: "contains_any", pattern: "^feat" },
      });

      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toEqual(["parameters", "operator"]);
      expect(issues[0]?.message).toBe(
        'Invalid option: expected one of "starts_with"|"ends_with"|"contains"|"regex"',
      );
    });
  });
});
