/**
 * Fixtures and helpers for the configuration JSON Schema scenarios.
 *
 * Kept out of `schema.steps.ts` so the step file holds only step definitions;
 * this module loads the committed schema once and exposes the pure walks over
 * it (`schemaProperty`, `collectParameterFragments`) plus the Ajv validator the
 * parity corpus runs.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
// The schema declares draft 2020-12, which needs Ajv's 2020 entry point;
// the default export only understands draft-07.
import Ajv from "ajv/dist/2020.js";
import { SCHEMA_FILE } from "../../src/config/json-schema.js";

export const PROJECT_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const COMMITTED_SCHEMA = readFileSync(join(PROJECT_ROOT, SCHEMA_FILE), "utf8");

function parseCommittedSchema(): Record<string, unknown> {
  try {
    return JSON.parse(COMMITTED_SCHEMA) as Record<string, unknown>;
  } catch (error) {
    throw new Error(
      `The committed schema ${SCHEMA_FILE} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

/** The committed schema parsed once; the walks and the validator share it. */
export const schemaDocument = parseCommittedSchema();

const ajv = new Ajv({ strict: false, allErrors: true });
/** The committed schema compiled for validating corpus documents. */
export const validate = ajv.compile(schemaDocument);

export function isSchemaNode(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Walk a path through the committed schema JSON, through `properties` or a structural key. */
export function schemaProperty(...path: string[]): Record<string, unknown> {
  let node: Record<string, unknown> = schemaDocument;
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

export const CURATED_PULL_REQUEST_PARAMETERS = [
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

export interface ParameterFragment {
  readonly ruleType: string | undefined;
  readonly properties: Record<string, unknown>;
}

export function schemaNodes(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isSchemaNode) : [];
}

export function ruleTypeName(typeNode: unknown): string | undefined {
  if (!isSchemaNode(typeNode)) return undefined;
  if (typeof typeNode.const === "string") return typeNode.const;
  const values = typeNode.enum;
  if (Array.isArray(values) && values.length === 1 && typeof values[0] === "string") {
    return values[0];
  }
  return undefined;
}

export function parameterFragment(
  typeNode: unknown,
  parametersNode: unknown,
): ParameterFragment | undefined {
  if (!isSchemaNode(parametersNode)) return undefined;
  const properties = parametersNode.properties;
  if (!isSchemaNode(properties)) return undefined;
  return { ruleType: ruleTypeName(typeNode), properties };
}

/**
 * Collect the parameters fragments from the rule-body item's `allOf` if/then
 * branches — the shape the generated schema uses for curated rule types.
 */
export function collectParameterFragments(ruleBody: Record<string, unknown>): ParameterFragment[] {
  const fragments: ParameterFragment[] = [];

  for (const entry of schemaNodes(ruleBody.allOf)) {
    const branch = isSchemaNode(entry.then) ? entry.then : undefined;
    const branchProperties = isSchemaNode(branch?.properties) ? branch.properties : undefined;
    if (branchProperties === undefined) continue;
    const typeNode =
      isSchemaNode(entry.if) && isSchemaNode(entry.if.properties)
        ? entry.if.properties.type
        : undefined;
    const fragment = parameterFragment(typeNode, branchProperties.parameters);
    if (fragment !== undefined) fragments.push(fragment);
  }

  return fragments;
}

export interface SchemaCheck {
  readonly status: number | null;
  readonly output: string;
}

export interface CorpusEntry {
  readonly doc: unknown;
  readonly expectValid: boolean;
}

export interface CorpusVerdict extends CorpusEntry {
  readonly schema: boolean;
  readonly runtime: boolean;
}
