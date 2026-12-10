# 0016. Curated Ruleset Rule Bodies Are Validated at Authoring Time

- Status: Accepted
- Date: 2026-12-10
- Issue: REC-71

## Context
A ruleset rule body was validated only by GitHub on write. A missing or mistyped
parameter surfaced as a sync-time 422, one field at a time, after the pull request
had already merged. The six rule types homelab configurations actually use have
documented parameter surfaces in GitHub's REST reference; the remaining types are
extended by GitHub regularly and cannot be frozen into a schema. Facts verified
against `github/rest-api-description` (`descriptions/api.github.com/api.github.com.json`,
the description that generates the docs.github.com rule-parameter tables; `ghec.json`
is identical for these schemas; the create/update ruleset request bodies reuse the
same `repository-rule-*` schemas, so their `required` arrays govern write-time
requiredness):

- `non_fast_forward` and `required_linear_history` document no parameters.
- `commit_message_pattern` documents no length constraint on `pattern`; the working
  assumption that an empty pattern is invalid does not hold in the reference, and the
  acceptance row that assumed it was replaced rather than the schema bent to match it.
- `pull_request` documents `required_approving_review_count` with bounds 0-10.
- The reference marks several parameters required; some third-party tooling treats
  them as optional in practice. Woodhouse follows the reference and fails closed,
  matching the posture of ADR 0002.

## Decision
We will validate rule bodies whose `type` is one of the six curated types
(`pull_request`, `required_status_checks`, `required_deployments`,
`required_linear_history`, `non_fast_forward`, `commit_message_pattern`) against
REST-derived zod schemas: parameter names, types, required-ness and bounds mirror the
reference; unknown parameter names fail closed; a type documenting no parameters
rejects a `parameters` key. A curated body also rejects unknown body-level keys, and its
nested parameter objects reject unknown keys, mirroring GitHub's rigid rule-body shape.
Every other rule type keeps today's passthrough: `type` required, the rest of the body
left for GitHub to validate on write. The published JSON Schema expresses the curated
shapes with if/then composition so editors validate curated bodies too; the runtime
dispatch and the generated fragments both derive from one registry in
`src/config/schema-rulesets.ts`. The BDD suite pins the behaviour: a curated body with an
extra body-level key is rejected by both the runtime validator and the published JSON
Schema. A parameter GitHub later adds to a curated type waits for a Woodhouse schema
bump; until then a configuration using it fails closed. That tradeoff is accepted,
matching ADR 0002.

## Options Considered
- Keep GitHub as the only validator: the error arrives after merge, one 422 at a time — lost.
- Curate all ~20 rule types: the list churns with every GitHub release and the prose
  list of supported types would harden into an enum by accident — lost.
- A zod discriminated union with a passthrough fallback: zod 4.6 rejects a catch-all
  discriminator, and a plain union lets a curated body with bad parameters slip through
  the fallback branch (probe-verified) — lost.
- A union `anyOf` in the published schema: the fallback branch matches every document,
  so editors would bless curated bodies the runtime rejects — lost.

## Consequences
Easier: authoring-time validation catches curated-body mistakes before merge, and
editors complete and validate rule bodies instead of stopping at `type`. Harder: a new
GitHub parameter on a curated type needs a Woodhouse schema bump before any
configuration can use it, and configurations carrying undocumented parameter
spellings on curated types must be corrected at authoring time. The rulesets prose
list of supported types stays indicative, not validation. Follow-up: REC-72
documents the curated surfaces in `docs/rulesets.md`.
