import { describe, expect, it } from "vitest";
import { curatedRuleBodySchemas, validateCuratedRuleBody } from "../src/config/schema-rulesets.js";

type CuratedResult = ReturnType<typeof validateCuratedRuleBody>;

/** Assert the body is accepted by the curated schema for `type`. */
function expectAccepted(type: string, body: unknown): void {
  const result: CuratedResult = validateCuratedRuleBody(type, body);
  if (result === undefined) throw new Error(`No curated schema for ${type}.`);
  expect(result.success, JSON.stringify(result.success ? undefined : result.error.issues)).toBe(
    true,
  );
}

/** Assert the body is rejected and return its issues. */
function rejectedIssues(
  type: string,
  body: unknown,
): { readonly path: readonly PropertyKey[]; readonly message: string }[] {
  const result: CuratedResult = validateCuratedRuleBody(type, body);
  if (result === undefined) throw new Error(`No curated schema for ${type}.`);
  if (result.success) throw new Error(`Expected ${type} to reject ${JSON.stringify(body)}.`);
  return result.error.issues.map(({ path, message }) => ({ path, message }));
}

/** Assert the body is rejected and return the failing issue paths. */
function rejectedPaths(type: string, body: unknown): readonly PropertyKey[][] {
  return rejectedIssues(type, body).map(({ path }) => path);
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
  });

  it("returns undefined for a prototype-named type", () => {
    expect(validateCuratedRuleBody("constructor", { type: "constructor" })).toBeUndefined();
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

    it("rejects a missing required parameter at its path", () => {
      const { required_approving_review_count: _omitted, ...rest } = complete;
      expect(
        rejectedPaths("pull_request", { type: "pull_request", parameters: rest }),
      ).toContainEqual(["parameters", "required_approving_review_count"]);
    });

    it("rejects a review count above the documented maximum", () => {
      const paths = rejectedPaths("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: 11 },
      });
      expect(paths).toContainEqual(["parameters", "required_approving_review_count"]);
    });

    it("rejects a review count below zero", () => {
      const paths = rejectedPaths("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: -1 },
      });
      expect(paths).toContainEqual(["parameters", "required_approving_review_count"]);
    });

    it("rejects a string where the review count expects a number", () => {
      const paths = rejectedPaths("pull_request", {
        type: "pull_request",
        parameters: { ...complete, required_approving_review_count: "one" },
      });
      expect(paths).toContainEqual(["parameters", "required_approving_review_count"]);
    });

    it("rejects an unknown parameter name", () => {
      const issues = rejectedIssues("pull_request", {
        type: "pull_request",
        parameters: { ...complete, unknown_parameter_name: true },
      });
      expect(issues).toContainEqual(
        expect.objectContaining({
          path: ["parameters"],
          message: expect.stringContaining("unknown_parameter_name"),
        }),
      );
    });

    it("rejects an extra body-level key", () => {
      const issues = rejectedIssues("pull_request", { type: "pull_request", extra: 1 });
      expect(issues).toContainEqual(
        expect.objectContaining({ path: [], message: expect.stringContaining("extra") }),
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

    it("accepts a body that omits parameters entirely", () => {
      expectAccepted("required_status_checks", { type: "required_status_checks" });
    });

    it("rejects a missing required parameter at its path", () => {
      const { strict_required_status_checks_policy: _omitted, ...rest } = complete;
      expect(
        rejectedPaths("required_status_checks", {
          type: "required_status_checks",
          parameters: rest,
        }),
      ).toContainEqual(["parameters", "strict_required_status_checks_policy"]);
    });

    it("rejects a non-string check context at its nested path", () => {
      const paths = rejectedPaths("required_status_checks", {
        type: "required_status_checks",
        parameters: { ...complete, required_status_checks: [{ context: 42 }] },
      });
      expect(paths).toContainEqual(["parameters", "required_status_checks", 0, "context"]);
    });
  });

  describe("required_deployments", () => {
    it("accepts a non-empty environment list", () => {
      expectAccepted("required_deployments", {
        type: "required_deployments",
        parameters: { required_deployment_environments: ["production"] },
      });
    });

    it("rejects a missing required parameter at its path", () => {
      expect(
        rejectedPaths("required_deployments", {
          type: "required_deployments",
          parameters: {},
        }),
      ).toContainEqual(["parameters", "required_deployment_environments"]);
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
      expect(issues).toContainEqual(
        expect.objectContaining({ path: [], message: expect.stringContaining("parameters") }),
      );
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
      expect(issues).toContainEqual(
        expect.objectContaining({ path: [], message: expect.stringContaining("parameters") }),
      );
    });
  });

  describe("commit_message_pattern", () => {
    it("accepts the required parameters and every optional parameter", () => {
      expectAccepted("commit_message_pattern", {
        type: "commit_message_pattern",
        parameters: { operator: "contains", pattern: "^feat", name: "conventional", negate: true },
      });
    });

    it("rejects a missing pattern at its path", () => {
      expect(
        rejectedPaths("commit_message_pattern", {
          type: "commit_message_pattern",
          parameters: { operator: "contains" },
        }),
      ).toContainEqual(["parameters", "pattern"]);
    });

    it("rejects an operator outside the documented enum", () => {
      expect(
        rejectedPaths("commit_message_pattern", {
          type: "commit_message_pattern",
          parameters: { operator: "contains_any", pattern: "^feat" },
        }),
      ).toContainEqual(["parameters", "operator"]);
    });
  });
});
