# Ruleset authoring reference

Woodhouse validates the rule bodies it curates when you write the config: a pull
request that touches a config file gets the `woodhouse/config` check, which
validates the proposed content, and editors validate the same shapes through the
[published JSON Schema](../schema/woodhouse.schema.json). Every other rule type
is passed through verbatim for GitHub to validate when the sync writes it. The
split is recorded in [ADR 0016](adr/0016-typed-curated-rule-bodies.md).

So a mistake in a curated body fails the pull request and names the failing
path, for example
`rulesets.0.rules.1.parameters.required_approving_review_count`. A mistake in
any other rule body fails later, mid-sync, as a 422 from GitHub.

## Envelope

Every entry under `rulesets:` is validated as a whole, and unknown top-level
keys are rejected.

| Field | Required | Default | Meaning |
| --- | --- | --- | --- |
| `name` | yes | none | The ruleset's name. It is the case-insensitive match key for updates, deletes and prune protection; two rulesets that differ only in case are rejected as a collision at authoring time. Every configured ruleset is re-declared wholesale on every sync (create or update, matched by name), not diffed. |
| `target` | no | `branch` | What the ruleset applies to: `branch`, `tag` or `push`. |
| `enforcement` | no | `active` | `active` enforces the rules, `evaluate` monitors without blocking, `disabled` is a no-op. |
| `conditions` | no | none | Only `ref_name` is accepted; see [ref_name conditions](#ref_name-conditions). |
| `bypass_actors` | no | none | Actors allowed to bypass the rules; see [bypass actors](#bypass-actors). |
| `rules` | no | `[]` | The rules applied. `type` is required on every entry, and the curated types are validated as described below. |

```yaml
rulesets:
  - name: main
    target: branch
    enforcement: active
    conditions:
      ref_name:
        include:
          - "~DEFAULT_BRANCH"
        exclude:
          - "refs/heads/experimental/*"
    bypass_actors:
      - actor_type: OrganizationAdmin   # no actor_id: the API ignores it for this type
        bypass_mode: pull_request
      - actor_type: User
        actor_id: 42
        bypass_mode: always
    rules:
      - type: required_linear_history
```

### ref_name conditions

`conditions` accepts only `ref_name`, with optional `include` and `exclude`
arrays of glob-ish name patterns. Entries are non-empty strings such as
`~DEFAULT_BRANCH` or `refs/heads/main`. Organization-level condition keys such
as `repository_name` return a 422 on the repository-rulesets endpoint, so
Woodhouse rejects them at authoring time rather than letting the sync fail.

```yaml
    conditions:
      ref_name:
        include:
          - "~DEFAULT_BRANCH"
          - "refs/heads/release/*"
        exclude:
          - "refs/heads/release/tmp-*"
```

### bypass actors

`bypass_actors` is a list of objects with three fields, and unknown fields are
rejected:

| Field | Required | Meaning |
| --- | --- | --- |
| `actor_type` | yes | One of `Integration`, `OrganizationAdmin`, `RepositoryRole`, `Team`, `DeployKey`, `User`. |
| `actor_id` | for 4 of 6 types | The actor's numeric ID, or `null`. Required for `Integration`, `RepositoryRole`, `Team` and `User`; ignored for `OrganizationAdmin`; must be null for `DeployKey`. |
| `bypass_mode` | no | `always` (default), `pull_request`, or `exempt`. |

Woodhouse does no ID resolution: the numeric `actor_id` comes from your own
lookup before you write the config. Use these documented routes, and take the
integer `id` field in each response, never `node_id`:

| `actor_type` | Lookup | Field |
| --- | --- | --- |
| `User` | `GET /users/{username}` | `id` |
| `Team` | `GET /orgs/{org}/teams/{team_slug}` | `id` |
| `Integration` | `GET /apps/{app_slug}` | `id` |
| `RepositoryRole` | `GET /orgs/{org}/custom-repository-roles` | `custom_roles[].id` |
| `OrganizationAdmin` | no lookup | no ID: `actor_id` is ignored, so send it `null` or omit it. Not applicable to personal repositories. |
| `DeployKey` | no lookup | no ID: the rules reference says `actor_id` should be `null` here. The `id` from `GET /repos/{owner}/{repo}/keys` is not used for this. |

[Users](https://docs.github.com/en/rest/users/users) ·
[teams](https://docs.github.com/en/rest/teams/teams) ·
[apps](https://docs.github.com/en/rest/apps/apps) ·
[custom repository roles](https://docs.github.com/en/enterprise-cloud@latest/rest/orgs/custom-roles)
(Enterprise feature) ·
[ruleset actor fields](https://docs.github.com/en/rest/repos/rules) ·
[deploy keys](https://docs.github.com/en/rest/deploy-keys/deploy-keys)

Where the lookups can trip you up:

- `User`: use `id`, not the login and not `node_id`.
- `Team`: use `id`, not `node_id` and not the `organization.id` nested in the
  response.
- `Integration`: use `id`, not `client_id` (`Iv1.…`) and not an installation ID.
- `RepositoryRole`: use `custom_roles[].id` from the list response; the
  single-role route is `GET /orgs/{org}/custom-repository-roles/{role_id}`.

## Curated rule types

Six types are validated at authoring time. Their parameter names, types,
requiredness and bounds mirror GitHub's REST reference exactly: unknown
parameter names fail closed with the parameter's path in the error, and a
parameter GitHub later adds needs a Woodhouse schema bump before a config can
use it. Curated bodies also reject unknown body-level keys, nested parameter
objects reject unknown keys, and a type that documents no parameters rejects a
`parameters` key.

### pull_request

| Parameter | Required | Meaning |
| --- | --- | --- |
| `required_approving_review_count` | yes | Approvals required before merge, integer 0 to 10. |
| `dismiss_stale_reviews_on_push` | yes | Dismiss approving reviews when a commit is pushed. |
| `require_code_owner_review` | yes | Require an approving review from a code owner. |
| `require_last_push_approval` | yes | Require the most recent push to be approved by someone other than the pusher. |
| `required_review_thread_resolution` | yes | Require every review thread to be resolved. |
| `allowed_merge_methods` | no | Array of `merge`, `squash`, `rebase`; GitHub requires at least one option on write. |
| `dismissal_restriction` | no | `{ enabled, allowed_actors? }`; `allowed_actors` is an array of `{ id, type }` where `type` is `User`, `Team`, `IntegrationInstallation` or `RepositoryRole`. |
| `require_extra_approval_for_unattributed_changes` | no | Require an extra approval when changes cannot be attributed to a GitHub user. |
| `required_reviewers` | no | Array of `{ file_patterns, minimum_approvals, reviewer }`; `reviewer` is `{ id, type: "Team" }`. |

```yaml
      - type: pull_request
        parameters:
          required_approving_review_count: 1
          dismiss_stale_reviews_on_push: true
          require_code_owner_review: true
          require_last_push_approval: false
          required_review_thread_resolution: true
          allowed_merge_methods:
            - squash
          dismissal_restriction:
            enabled: true
            allowed_actors:
              - id: 42
                type: User
          required_reviewers:
            - file_patterns:
                - "src/**"
              minimum_approvals: 1
              reviewer:
                id: 7           # a team ID, from GET /orgs/{org}/teams/{team_slug}
                type: Team
```

### required_status_checks

| Parameter | Required | Meaning |
| --- | --- | --- |
| `required_status_checks` | yes | Array of `{ context, integration_id? }`; `context` is the check name and `integration_id` is the GitHub App that must provide it. |
| `strict_required_status_checks_policy` | yes | Require the branch to be up to date with the base branch before merging. |
| `do_not_enforce_on_create` | no | Do not enforce the checks when a branch is first created. |

```yaml
      - type: required_status_checks
        parameters:
          required_status_checks:
            - context: ci/build
            - context: woodhouse/white-glove
              integration_id: 12345   # the App that must report this check
          strict_required_status_checks_policy: true
```

### required_deployments

| Parameter | Required | Meaning |
| --- | --- | --- |
| `required_deployment_environments` | yes | Array of environment names that must succeed before merge. |

```yaml
      - type: required_deployments
        parameters:
          required_deployment_environments:
            - production
```

### required_linear_history

Documents no parameters; a `parameters` key is rejected.

```yaml
      - type: required_linear_history
```

### non_fast_forward

Documents no parameters; a `parameters` key is rejected.

```yaml
      - type: non_fast_forward
```

### commit_message_pattern

| Parameter | Required | Meaning |
| --- | --- | --- |
| `operator` | yes | How the pattern is matched: `starts_with`, `ends_with`, `contains` or `regex`. |
| `pattern` | yes | The string the commit message is matched against. The REST reference documents no length constraint on it. |
| `name` | no | How this rule appears when configuring it (users see it in the branch protection summary). |
| `negate` | no | If true, the rule fails when the pattern matches. |

```yaml
      - type: commit_message_pattern
        parameters:
          operator: starts_with
          pattern: "feat: "        # subjects must open with a conventional-commit type
          name: Conventional commit subject
```

## Rule types that are not curated

`type` is required for every rule body. For the types below, Woodhouse checks
only that much and passes the rest of the body through, so GitHub validates the
body on write. Their parameter surfaces are GitHub's to document, and GitHub
extends the set regularly, which is why this is a list and not an enum.

- `creation`: who may create matching refs. Not curated; GitHub validates the body on write.
- `update`: who may push to matching refs. Not curated; GitHub validates the body on write.
- `deletion`: who may delete matching refs. Not curated; GitHub validates the body on write.
- `merge_queue`: merge through a queue. Not curated; GitHub validates the body on write.
- `required_signatures`: require signed commits. Not curated; GitHub validates the body on write.
- `commit_author_email_pattern`: constrain the author email. Not curated; GitHub validates the body on write.
- `committer_email_pattern`: constrain the committer email. Not curated; GitHub validates the body on write.
- `branch_name_pattern`: constrain branch names. Not curated; GitHub validates the body on write.
- `tag_name_pattern`: constrain tag names. Not curated; GitHub validates the body on write.
- `workflows`: require named workflows to pass. Not curated; GitHub validates the body on write.
- `code_scanning`: code scanning results threshold. Not curated; GitHub validates the body on write.
- `code_quality`: code quality results threshold. Not curated; GitHub validates the body on write.
- `code_coverage`: coverage threshold. Not curated; GitHub validates the body on write.
- `copilot_code_review`: require Copilot code review. Not curated; GitHub validates the body on write.
- `license_compliance_scanning`: license compliance gate. Not curated; GitHub validates the body on write.
- `file_path_restriction`: restrict the paths a push may touch. Not curated; GitHub validates the body on write.
- `max_file_path_length`: cap path length. Not curated; GitHub validates the body on write.
- `file_extension_restriction`: restrict file extensions. Not curated; GitHub validates the body on write.
- `max_file_size`: cap file size. Not curated; GitHub validates the body on write.

`secret_scanning` appears in GitHub's rules documentation but is absent from the
REST array of rule types, so it is not part of the supported list above.

## Pruning is destructive

`settings.pruneRulesets` defaults to false. When it is true, a sync deletes
every ruleset in the repository that is not named in the configuration,
including rulesets created by hand outside Woodhouse. GitHub's ruleset API
carries no ownership metadata, so prune cannot tell a hand-made ruleset from a
managed one. Turn it on only when the ruleset list in the configuration is
genuinely the whole truth for the repository.
