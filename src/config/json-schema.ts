/**
 * JSON Schema for `woodhouse.yml`, derived from the zod definitions.
 *
 * Generated rather than hand-written so the two cannot drift: if they
 * disagreed, an editor would bless a configuration the bot then rejects, which
 * is worse than having no schema at all. CI regenerates and diffs against the
 * committed copy — see `npm run schema:check`. The rule-body node is overridden
 * after generation: curated rule parameters are described with if/then
 * composition, because the runtime dispatch is a `superRefine` that zod's JSON
 * Schema generator cannot otherwise express.
 */

import { z } from "zod";
import { ruleBodySchema, woodhouseConfigSchema } from "./schema.js";
import { curatedRuleBodies } from "./schema-rulesets.js";

const REPO = "recursive-cloud/woodhouse";

/** Where editors should fetch the schema from. */
export const SCHEMA_URL = `https://raw.githubusercontent.com/${REPO}/main/schema/woodhouse.schema.json`;

/** Path of the committed copy, relative to the repository root. */
export const SCHEMA_FILE = "schema/woodhouse.schema.json";

/** The modeline that makes editors pick the schema up automatically. */
export const SCHEMA_MODELINE = `# yaml-language-server: $schema=${SCHEMA_URL}`;

export function buildJsonSchema(): string {
  const schema = z.toJSONSchema(woodhouseConfigSchema, {
    // "input" matters: in output mode every field carrying a default is
    // reported as required, so an editor would flag a perfectly valid minimal
    // config as missing dozens of keys.
    io: "input",
    override: (ctx) => {
      if (ctx.zodSchema !== ruleBodySchema) return;
      Object.assign(ctx.jsonSchema, curatedRuleBodyJsonSchema());
    },
  });

  const document = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: SCHEMA_URL,
    title: "Woodhouse configuration",
    description:
      "Configuration for the Woodhouse GitHub App. Place at " +
      "`.github/woodhouse.yml` in a repository, or `woodhouse.yml` in the " +
      "owner's `.github-private` repository to set an owner-wide baseline.",
    ...schema,
  };

  // Trailing newline so the file diffs cleanly and satisfies POSIX tooling.
  return `${JSON.stringify(document, null, 2)}\n`;
}

/**
 * The rule-body constraints for curated types, expressed as if/then entries so
 * the base passthrough node keeps accepting every other rule type. Each branch
 * declares `type` so `additionalProperties: false` rejects extra body-level
 * keys exactly like the runtime; the two no-parameter types use
 * `not: { required: ["parameters"] }` so an editor rejects a parameters key
 * exactly like the runtime does.
 */
function curatedRuleBodyJsonSchema(): Record<string, unknown> {
  return {
    allOf: curatedRuleBodies.map(({ type, parameters }) => {
      const branch =
        parameters === undefined
          ? {
              properties: { type: true },
              additionalProperties: false,
              not: { required: ["parameters"] },
            }
          : {
              properties: { type: true, parameters: parametersFragment(parameters) },
              additionalProperties: false,
            };
      return {
        if: { properties: { type: { const: type } }, required: ["type"] },
        // JSON Schema's conditional keyword; it is data, not a thenable.
        // oxlint-disable-next-line unicorn/no-thenable
        then: branch,
      };
    }),
  };
}

/**
 * The parameters schema as a subschema: strip the standalone `$schema` marker
 * zod emits so the fragment inherits the root document's dialect.
 */
function parametersFragment(schema: z.ZodObject): Record<string, unknown> {
  const fragment = z.toJSONSchema(schema, { io: "input", reused: "inline" });
  delete fragment.$schema;
  return fragment;
}
