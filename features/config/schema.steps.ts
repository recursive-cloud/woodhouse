import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, expect } from "vitest";
import { loadFeature, describeFeature } from "@amiceli/vitest-cucumber";
import yaml from "js-yaml";
// The schema declares draft 2020-12, which needs Ajv's 2020 entry point;
// the default export only understands draft-07.
import Ajv from "ajv/dist/2020.js";
import { SCHEMA_FILE } from "../../src/config/json-schema.js";
import { parseConfig } from "../../src/config/schema.js";
import { readCell } from "../support/scenario.js";

const feature = await loadFeature("features/config/schema.feature");

const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const COMMITTED_SCHEMA = readFileSync(join(PROJECT_ROOT, SCHEMA_FILE), "utf8");
const document = JSON.parse(COMMITTED_SCHEMA) as Record<string, unknown>;

const ajv = new Ajv({ strict: false, allErrors: true });
const validate = ajv.compile(JSON.parse(COMMITTED_SCHEMA));

function isSchemaNode(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Walk a path through the committed schema JSON, through `properties` or a structural key. */
function schemaProperty(...path: string[]): Record<string, unknown> {
  let node: Record<string, unknown> = document;
  for (const key of path) {
    const properties = isSchemaNode(node.properties) ? node.properties : undefined;
    const next = properties !== undefined && key in properties ? properties[key] : node[key];
    if (!isSchemaNode(next)) {
      throw new Error(`The committed schema has no ${path.join(".")} node.`);
    }
    node = next;
  }
  return node;
}

const CURATED_PULL_REQUEST_PARAMETERS = [
  "required_approving_review_count",
  "dismiss_stale_reviews_on_push",
  "require_code_owner_review",
  "require_last_push_approval",
  "required_review_thread_resolution",
  "allowed_merge_methods",
  "dismissal_restriction",
  "require_extra_approval_for_unattributed_changes",
  "required_reviewers",
] as const;

interface ParameterFragment {
  readonly ruleType: string | undefined;
  readonly properties: Record<string, unknown>;
}

function schemaNodes(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isSchemaNode) : [];
}

function ruleTypeName(typeNode: unknown): string | undefined {
  if (!isSchemaNode(typeNode)) return undefined;
  if (typeof typeNode.const === "string") return typeNode.const;
  const values = typeNode.enum;
  if (Array.isArray(values) && values.length === 1 && typeof values[0] === "string") {
    return values[0];
  }
  return undefined;
}

function parameterFragment(
  typeNode: unknown,
  parametersNode: unknown,
): ParameterFragment | undefined {
  if (!isSchemaNode(parametersNode)) return undefined;
  const properties = parametersNode.properties;
  if (!isSchemaNode(properties)) return undefined;
  return { ruleType: ruleTypeName(typeNode), properties };
}

function directFragment(node: Record<string, unknown>): ParameterFragment | undefined {
  if (!CURATED_PULL_REQUEST_PARAMETERS.some((name) => name in node)) return undefined;
  return { ruleType: ruleTypeName(node.type), properties: node };
}

/**
 * Collect every parameters-shaped fragment reachable from the rule-body item
 * node: the node's own parameters, `allOf` if/then branches, and the branches
 * of `anyOf`/`oneOf` unions.
 */
function collectParameterFragments(ruleBody: Record<string, unknown>): ParameterFragment[] {
  const fragments: ParameterFragment[] = [];
  const properties = isSchemaNode(ruleBody.properties) ? ruleBody.properties : undefined;

  if (properties !== undefined) {
    const wrapped = parameterFragment(properties.type, properties.parameters);
    const direct = wrapped ?? directFragment(properties);
    if (direct !== undefined) fragments.push(direct);
  }

  for (const entry of schemaNodes(ruleBody.allOf)) {
    const branch = isSchemaNode(entry.then) ? entry.then : undefined;
    const branchProperties = isSchemaNode(branch?.properties) ? branch.properties : undefined;
    if (branchProperties === undefined) continue;
    const typeNode =
      isSchemaNode(entry.if) && isSchemaNode(entry.if.properties)
        ? entry.if.properties.type
        : undefined;
    const wrapped = parameterFragment(typeNode, branchProperties.parameters);
    const direct = wrapped ?? directFragment(branchProperties);
    if (direct !== undefined) fragments.push(direct);
  }

  for (const branch of [...schemaNodes(ruleBody.anyOf), ...schemaNodes(ruleBody.oneOf)]) {
    const branchProperties = isSchemaNode(branch.properties) ? branch.properties : undefined;
    if (branchProperties === undefined) continue;
    const wrapped = parameterFragment(branchProperties.type, branchProperties.parameters);
    const direct = wrapped ?? directFragment(branchProperties);
    if (direct !== undefined) fragments.push(direct);
  }

  return fragments;
}

interface SchemaCheck {
  readonly status: number | null;
  readonly output: string;
}

interface CorpusEntry {
  readonly doc: unknown;
  readonly expectValid: boolean;
}

interface CorpusVerdict extends CorpusEntry {
  readonly schema: boolean;
  readonly runtime: boolean;
}

const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describeFeature(feature, ({ ScenarioOutline, Scenario }) => {
  ScenarioOutline(`Drift fails CI`, ({ Given, When, Then }, variables) => {
    let workDir: string | undefined;
    let checked: SchemaCheck | undefined;

    Given(`the committed JSON Schema <state>`, () => {
      const state = readCell(variables, "state").trim();
      if (
        state !== "matches the zod definitions" &&
        state !== "has drifted from the zod definitions" &&
        state !== "is missing"
      ) {
        throw new Error(`Unrecognised committed schema state: ${JSON.stringify(state)}`);
      }

      workDir = mkdtempSync(join(tmpdir(), "woodhouse-schema-"));
      tempDirs.push(workDir);
      if (state === "is missing") return;

      mkdirSync(join(workDir, dirname(SCHEMA_FILE)), { recursive: true });
      copyFileSync(join(PROJECT_ROOT, SCHEMA_FILE), join(workDir, SCHEMA_FILE));

      if (state === "has drifted from the zod definitions") {
        const drifted = JSON.parse(COMMITTED_SCHEMA) as Record<string, unknown>;
        delete drifted.description;
        writeFileSync(join(workDir, SCHEMA_FILE), `${JSON.stringify(drifted, null, 2)}\n`);
      }
    });
    When(`the schema check runs`, () => {
      if (workDir === undefined) throw new Error("The schema state has not been prepared yet.");
      const result = spawnSync(
        process.execPath,
        [
          join(PROJECT_ROOT, "node_modules/.bin/tsx"),
          join(PROJECT_ROOT, "scripts/check-schema.ts"),
        ],
        { cwd: workDir, encoding: "utf8" },
      );
      expect(result.error).toBeUndefined();
      checked = {
        status: result.status,
        output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
      };
    });
    Then(`it <result>`, () => {
      if (checked === undefined) throw new Error("The schema check has not run yet.");
      const result = readCell(variables, "result").trim();

      if (result === "passes") {
        expect(checked.status, checked.output).toBe(0);
        expect(checked.output).toContain("is up to date");
        return;
      }

      if (result === `fails and says to run "npm run schema:generate"`) {
        expect(checked.status, checked.output).not.toBe(0);
        expect(checked.output).toContain("npm run schema:generate");
        return;
      }

      throw new Error(`Unrecognised schema check result phrase: ${JSON.stringify(result)}`);
    });
  });

  Scenario(`Parity corpus`, ({ Given, When, Then }) => {
    let corpus: CorpusEntry[] | undefined;
    let verdicts: CorpusVerdict[] | undefined;

    Given(
      `a corpus of valid and invalid configuration documents including the shipped example`,
      () => {
        const example = yaml.load(
          readFileSync(join(PROJECT_ROOT, "woodhouse.example.yml"), "utf8"),
        );
        corpus = [
          { doc: {}, expectValid: true },
          { doc: example, expectValid: true },
          { doc: { gatekeper: {} }, expectValid: false },
          { doc: { autoApproval: { allowedActor: ["me"] } }, expectValid: false },
          {
            doc: {
              autoApproval: {
                allowedActors: { owners: ["my-user"], bots: ["renovate[bot]"] },
              },
            },
            expectValid: true,
          },
          {
            doc: { autoApproval: { allowedActors: { bots: ["org/team"] } } },
            expectValid: false,
          },
          { doc: { autoApproval: { allowedActors: ["renovate[bot]"] } }, expectValid: false },
          { doc: { gatekeeper: { enabled: "yes" } }, expectValid: false },
          { doc: { gatekeeper: { gracePeriodSeconds: 99999 } }, expectValid: false },
          { doc: { gatekeeper: { strictChecks: ["build"] } }, expectValid: true },
          { doc: { repository: { private: true } }, expectValid: false },
          { doc: { repository: { archived: true } }, expectValid: false },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [
                    {
                      type: "pull_request",
                      parameters: {
                        required_approving_review_count: 1,
                        dismiss_stale_reviews_on_push: false,
                        require_code_owner_review: false,
                        require_last_push_approval: false,
                        required_review_thread_resolution: false,
                      },
                    },
                  ],
                },
              ],
            },
            expectValid: true,
          },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [
                    {
                      type: "pull_request",
                      parameters: {
                        dismiss_stale_reviews_on_push: false,
                        require_code_owner_review: false,
                        require_last_push_approval: false,
                        required_review_thread_resolution: false,
                      },
                    },
                  ],
                },
              ],
            },
            expectValid: false,
          },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [
                    {
                      type: "pull_request",
                      parameters: {
                        required_approving_review_count: 1,
                        dismiss_stale_reviews_on_push: false,
                        require_code_owner_review: false,
                        require_last_push_approval: false,
                        required_review_thread_resolution: false,
                        unknown_parameter_name: true,
                      },
                    },
                  ],
                },
              ],
            },
            expectValid: false,
          },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [
                    {
                      type: "pull_request",
                      parameters: {
                        required_approving_review_count: 1,
                        dismiss_stale_reviews_on_push: false,
                        require_code_owner_review: false,
                        require_last_push_approval: false,
                        required_review_thread_resolution: false,
                      },
                      extra: 1,
                    },
                  ],
                },
              ],
            },
            expectValid: false,
          },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [{ type: "non_fast_forward", parameters: {} }],
                },
              ],
            },
            expectValid: false,
          },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [
                    {
                      type: "commit_message_pattern",
                      parameters: { operator: "contains_any", pattern: "^feat" },
                    },
                  ],
                },
              ],
            },
            expectValid: false,
          },
          {
            doc: {
              rulesets: [
                {
                  name: "corpus",
                  target: "branch",
                  enforcement: "active",
                  rules: [{ type: "brand_new_thing", parameters: { whatever: { nested: true } } }],
                },
              ],
            },
            expectValid: true,
          },
        ];
      },
    );
    When(`the corpus runs through the published schema and the runtime validator`, () => {
      if (corpus === undefined) throw new Error("The corpus has not been built yet.");
      verdicts = corpus.map(({ doc, expectValid }) => ({
        doc,
        expectValid,
        schema: validate(doc) as boolean,
        runtime: parseConfig(doc).ok,
      }));
    });
    Then(`their verdicts agree on every document`, () => {
      if (verdicts === undefined) throw new Error("The corpus has not run yet.");

      expect(verdicts.length).toBeGreaterThan(0);
      expect(verdicts.some((verdict) => verdict.expectValid)).toBe(true);
      expect(verdicts.some((verdict) => !verdict.expectValid)).toBe(true);

      const disagreements = verdicts.filter((verdict) => verdict.schema !== verdict.runtime);
      expect(
        disagreements,
        `schema and runtime disagree: ${JSON.stringify(disagreements)}`,
      ).toEqual([]);

      // Agreement alone would pass if both rejected the shipped example, so
      // the documents the corpus declares valid must be accepted by both.
      const unexpectedRejections = verdicts
        .filter((verdict) => verdict.expectValid && (!verdict.schema || !verdict.runtime))
        .map((verdict) => verdict.doc);
      expect(
        unexpectedRejections,
        `corpus documents expected valid were rejected: ${JSON.stringify(unexpectedRejections)}`,
      ).toEqual([]);

      const unexpectedAcceptances = verdicts
        .filter((verdict) => !verdict.expectValid && verdict.schema !== false)
        .map((verdict) => verdict.doc);
      expect(
        unexpectedAcceptances,
        `corpus documents expected invalid were accepted: ${JSON.stringify(unexpectedAcceptances)}`,
      ).toEqual([]);
    });
  });

  Scenario(`Hover on rulesets`, ({ When, Then }) => {
    let rulesets: Record<string, unknown> | undefined;

    When(`an editor hovers the "rulesets" key in a "woodhouse.yml"`, () => {
      rulesets = schemaProperty("rulesets");
    });
    Then(
      `the schema shows guidance including the supported rule types, the "ref_name" condition shape, and a worked example`,
      () => {
        if (rulesets === undefined) throw new Error("The rulesets node has not been read yet.");
        const description = rulesets.description;
        if (typeof description !== "string") {
          throw new Error("The rulesets node carries no description.");
        }

        expect(description).toContain("ref_name");
        // Two names that appear in the supported-rule-types prose.
        expect(description).toContain("workflows");
        expect(description).toContain("code_scanning");

        const examples = rulesets.examples;
        expect(Array.isArray(examples) && examples.length > 0).toBe(true);
      },
    );
  });

  Scenario(`Example on a fiddly field`, ({ When, Then }) => {
    let strictChecks: Record<string, unknown> | undefined;

    When(`an editor requests completion for "strictChecks"`, () => {
      strictChecks = schemaProperty("gatekeeper", "strictChecks");
    });
    Then(`the schema offers an example value`, () => {
      if (strictChecks === undefined) {
        throw new Error("The strictChecks node has not been read yet.");
      }
      const examples = strictChecks.examples;
      expect(Array.isArray(examples) && examples.length > 0).toBe(true);
    });
  });

  Scenario(`Prune described truthfully`, ({ When, Then, And }) => {
    let description: string | undefined;

    const requireDescription = (): string => {
      if (description === undefined)
        throw new Error("The pruneRulesets description has not been read yet.");
      return description;
    };

    When(`the "pruneRulesets" description is read from the schema`, () => {
      const node = schemaProperty("settings", "pruneRulesets");
      if (typeof node.description !== "string") {
        throw new Error("The pruneRulesets node carries no description.");
      }
      description = node.description;
    });
    Then(
      `it states that every ruleset absent from the configuration is deleted, including hand-made ones`,
      () => {
        expect(requireDescription()).toContain("not named in this configuration");
        expect(requireDescription()).toContain("including rulesets created outside Woodhouse");
      },
    );
    And(`that the setting is off by default`, () => {
      expect(requireDescription()).toContain("Off by default");
    });
  });

  Scenario(`Completions for a curated rule body`, ({ When, Then }) => {
    let fragments: ParameterFragment[] = [];

    When(`an editor requests completion for the parameters of a "pull_request" rule`, () => {
      const ruleBody = schemaProperty("rulesets", "items", "properties", "rules", "items");
      fragments = collectParameterFragments(ruleBody);
    });
    Then(`the schema offers each documented parameter with its description`, () => {
      const pullRequest = fragments.find((fragment) => fragment.ruleType === "pull_request");
      if (pullRequest === undefined) {
        throw new Error("The published schema does not describe curated rule parameters yet.");
      }

      for (const name of CURATED_PULL_REQUEST_PARAMETERS) {
        const property = pullRequest.properties[name];
        if (!isSchemaNode(property)) {
          throw new Error(`The pull_request rule body schema has no "${name}" parameter.`);
        }
        const description = property.description;
        if (typeof description !== "string" || description.trim() === "") {
          throw new Error(`The "${name}" parameter carries no description.`);
        }
      }
    });
  });
});
