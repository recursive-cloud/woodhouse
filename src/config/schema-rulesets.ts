/**
 * Curated ruleset rule bodies and the rulesets section schema.
 *
 * The six curated parameter surfaces mirror GitHub's REST reference and carry
 * their own required/optional shape. The rule-body dispatch below validates
 * curated types while leaving every other rule body to GitHub's write-time
 * validation; `rulesetSchema` builds on it. Kept in this file rather than
 * `schema.ts` so the curated registry and the schema that consumes it live
 * together, following the one-domain-per-schema-*.ts pattern.
 *
 * The `required` split and bounds mirror the `repository-rule-*` schemas in
 * `github/rest-api-description`, which also govern the create/update ruleset
 * request bodies. Do not add constraints the reference does not carry.
 */

import { z } from "zod";

const dismissalRestrictionSchema = z
  .object({
    enabled: z.boolean().describe("Whether the dismissal restriction is enforced."),
    allowed_actors: z
      .array(
        z
          .object({
            id: z.number().int().describe("Numeric ID of the actor."),
            type: z
              .enum(["User", "Team", "IntegrationInstallation", "RepositoryRole"])
              .describe("The kind of actor whose review may be dismissed."),
          })
          .strict(),
      )
      .optional()
      .describe("Actors whose approving reviews may be dismissed."),
  })
  .strict();

const requiredReviewersSchema = z
  .object({
    file_patterns: z
      .array(z.string())
      .describe("File patterns the reviewer requirement applies to."),
    minimum_approvals: z
      .number()
      .int()
      .describe("Minimum number of approvals required from the reviewer."),
    reviewer: z
      .object({
        id: z.number().int().describe("Numeric ID of the required reviewer."),
        type: z.literal("Team").describe("The kind of required reviewer."),
      })
      .strict(),
  })
  .strict();

const pullRequestParametersSchema = z
  .object({
    required_approving_review_count: z
      .number()
      .int()
      .min(0)
      .max(10)
      .describe("The number of approvals required before a pull request can be merged (0-10)."),
    dismiss_stale_reviews_on_push: z
      .boolean()
      .describe("Dismiss approving reviews when a new commit is pushed to the pull request."),
    require_code_owner_review: z
      .boolean()
      .describe("Require an approving review from a code owner."),
    require_last_push_approval: z
      .boolean()
      .describe("Require the most recent push to be approved by someone other than the pusher."),
    required_review_thread_resolution: z
      .boolean()
      .describe("Require all review threads on a pull request to be resolved."),
    allowed_merge_methods: z
      .array(z.enum(["merge", "squash", "rebase"]))
      .optional()
      .describe("Merge methods allowed for pull requests in this ruleset."),
    dismissal_restriction: dismissalRestrictionSchema
      .optional()
      .describe("Restrict who may dismiss reviews, and whose approvals a dismissal covers."),
    require_extra_approval_for_unattributed_changes: z
      .boolean()
      .optional()
      .describe("Require an extra approval when changes cannot be attributed to a GitHub user."),
    required_reviewers: z
      .array(requiredReviewersSchema)
      .optional()
      .describe("Reviewers whose approval is required for matching files."),
  })
  .strict();

const requiredStatusChecksParametersSchema = z
  .object({
    required_status_checks: z
      .array(
        z
          .object({
            context: z.string().describe("The name of the required status check."),
            integration_id: z
              .number()
              .int()
              .optional()
              .describe("The ID of the GitHub App that must provide the check."),
          })
          .strict(),
      )
      .describe("Status checks that must pass before a pull request can be merged."),
    strict_required_status_checks_policy: z
      .boolean()
      .describe("Require the branch to be up to date with the base branch before merging."),
    do_not_enforce_on_create: z
      .boolean()
      .optional()
      .describe("Do not enforce the required status checks when a branch is first created."),
  })
  .strict();

const requiredDeploymentsParametersSchema = z
  .object({
    required_deployment_environments: z
      .array(z.string())
      .describe("Deployment environments that must succeed before a pull request can be merged."),
  })
  .strict();

const commitMessagePatternParametersSchema = z
  .object({
    operator: z
      .enum(["starts_with", "ends_with", "contains", "regex"])
      .describe("How the pattern is matched against the commit message."),
    pattern: z.string().describe("The pattern the commit message is matched against."),
    name: z
      .string()
      .optional()
      .describe("How the rule appears to users in the branch protection summary."),
    negate: z.boolean().optional().describe("If true, the rule fails when the pattern matches."),
  })
  .strict();

const pullRequestRuleBodySchema = z
  .object({
    type: z.literal("pull_request"),
    parameters: pullRequestParametersSchema.optional(),
  })
  .strict();

const requiredStatusChecksRuleBodySchema = z
  .object({
    type: z.literal("required_status_checks"),
    parameters: requiredStatusChecksParametersSchema.optional(),
  })
  .strict();

const requiredDeploymentsRuleBodySchema = z
  .object({
    type: z.literal("required_deployments"),
    parameters: requiredDeploymentsParametersSchema.optional(),
  })
  .strict();

const requiredLinearHistoryRuleBodySchema = z
  .object({ type: z.literal("required_linear_history") })
  .strict();

const nonFastForwardRuleBodySchema = z.object({ type: z.literal("non_fast_forward") }).strict();

const commitMessagePatternRuleBodySchema = z
  .object({
    type: z.literal("commit_message_pattern"),
    parameters: commitMessagePatternParametersSchema.optional(),
  })
  .strict();

/** One curated rule type: its whole-body schema and its parameters schema (if any). */
export interface CuratedRuleBody {
  readonly type: string;
  readonly schema: z.ZodObject;
  readonly parameters: z.ZodObject | undefined;
}

/** The rule types Woodhouse validates itself; every other type passes through. */
export const curatedRuleBodies: readonly CuratedRuleBody[] = [
  {
    type: "pull_request",
    schema: pullRequestRuleBodySchema,
    parameters: pullRequestParametersSchema,
  },
  {
    type: "required_status_checks",
    schema: requiredStatusChecksRuleBodySchema,
    parameters: requiredStatusChecksParametersSchema,
  },
  {
    type: "required_deployments",
    schema: requiredDeploymentsRuleBodySchema,
    parameters: requiredDeploymentsParametersSchema,
  },
  {
    type: "required_linear_history",
    schema: requiredLinearHistoryRuleBodySchema,
    parameters: undefined,
  },
  {
    type: "non_fast_forward",
    schema: nonFastForwardRuleBodySchema,
    parameters: undefined,
  },
  {
    type: "commit_message_pattern",
    schema: commitMessagePatternRuleBodySchema,
    parameters: commitMessagePatternParametersSchema,
  },
];

/** The curated schemas keyed by rule type. */
export const curatedRuleBodySchemas: Record<string, z.ZodObject> = Object.fromEntries(
  curatedRuleBodies.map(({ type, schema }) => [type, schema]),
);

/**
 * Validate a rule body against its curated schema. Returns `undefined` for a
 * type Woodhouse does not curate, which the caller treats as passthrough.
 */
export function validateCuratedRuleBody(
  type: string,
  body: unknown,
): z.ZodSafeParseResult<unknown> | undefined {
  if (!Object.hasOwn(curatedRuleBodySchemas, type)) return undefined;
  return curatedRuleBodySchemas[type]?.safeParse(body);
}

/**
 * A rule body. `type` is required and the curated types are validated against
 * their REST-derived parameter schemas; every other type passes through
 * untouched for GitHub to validate on write.
 */
export const ruleBodySchema = z
  .object({
    type: z.string().trim().min(1).describe("Rule type (e.g. `pull_request`)."),
  })
  .passthrough()
  .superRefine((body, ctx) => {
    const result = validateCuratedRuleBody(body.type, body);
    if (result === undefined || result.success) return;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: "custom", message: issue.message, path: issue.path });
    }
  });

export const rulesetSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .describe(
        "Ruleset name. The case-insensitive match key for updates, deletes, and prune protection — two rulesets differing only in case are rejected as a collision at authoring time.",
      ),
    target: z
      .enum(["branch", "tag", "push"])
      .default("branch")
      .describe("What the ruleset applies to: branch, tag, or push."),
    enforcement: z
      .enum(["active", "evaluate", "disabled"])
      .default("active")
      .describe("active enforces; evaluate monitors without blocking; disabled is a no-op."),
    bypass_actors: z
      .array(
        z
          .object({
            actor_id: z
              .number()
              .int()
              .nullable()
              .optional()
              .describe(
                "The specific actor's ID (user, team, org role, deploy key, or integration).",
              ),
            actor_type: z
              .enum([
                "Integration",
                "OrganizationAdmin",
                "RepositoryRole",
                "Team",
                "DeployKey",
                "User",
              ])
              .describe("The kind of actor that may bypass."),
            bypass_mode: z
              .enum(["always", "pull_request", "exempt"])
              .optional()
              .describe("Scope of the bypass: always, pull_request only, or exempt."),
          })
          .strict(),
      )
      .optional()
      .describe(
        "Actors allowed to bypass this ruleset. actor_type selects the kind, actor_id names the specific actor, bypass_mode controls scope (mirrors the REST reference).",
      ),
    conditions: z
      .object({
        ref_name: z
          .object({
            include: z
              .array(z.string().trim().min(1))
              .optional()
              .describe("Glob-ish name patterns the ruleset applies to."),
            exclude: z
              .array(z.string().trim().min(1))
              .optional()
              .describe("Glob-ish name patterns the ruleset must not apply to."),
          })
          .strict()
          .optional()
          .describe("Patterns the ruleset applies to, as include/exclude name globs."),
      })
      .strict()
      .optional()
      .describe(
        "Conditions. Accepts only `ref_name` — organization-level condition keys 422 on the repository-rulesets endpoint, so they are rejected at authoring time rather than mid-sync.",
      ),
    rules: z
      .array(ruleBodySchema)
      .default([])
      .describe(
        "The rules applied. `type` is required (catches obvious mistakes); curated rule types have their parameters validated at authoring time, and every other rule body passes through for GitHub to validate on write.",
      ),
  })
  .strict();
