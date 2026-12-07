/**
 * **The one deep walker** for the contract's key proofs (Beta 1 chunk 0 plan, PR 2): the property
 * names a JSON Schema declares at any depth, the nodes that hold a keyword, and the keys and ids a
 * value holds at any depth. `program/read-shapes.test.ts` and `program/id-case.test.ts` read it, and
 * a later "no shape names X" check reads it too, never a walker of its own. Test support only:
 * nothing in the app imports it.
 */

import { z } from 'zod';

import { uuidSchema } from '../id';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Where a JSON Schema keeps a schema of its own: one schema, or a list of them. */
const ONE_SCHEMA = ['items', 'additionalProperties', 'not', 'propertyNames'] as const;
const SCHEMA_LISTS = ['anyOf', 'oneOf', 'allOf', 'prefixItems'] as const;
const SCHEMA_MAPS = ['properties', '$defs', 'definitions', 'patternProperties'] as const;

/** Calls `visit` with each property name declared anywhere in `schema`, and that property's schema. */
function eachProperty(schema: unknown, visit: (name: string, property: unknown) => void): void {
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!isObject(node)) return;
    if (isObject(node.properties)) {
      for (const [name, property] of Object.entries(node.properties)) visit(name, property);
    }
    for (const key of SCHEMA_MAPS) {
      const map = node[key];
      if (isObject(map)) Object.values(map).forEach(walk);
    }
    for (const key of [...ONE_SCHEMA, ...SCHEMA_LISTS]) walk(node[key]);
  };
  walk(schema);
}

/**
 * Every property name declared anywhere in `schema`: under `properties` at any depth, through
 * `items`, `prefixItems`, `anyOf`, `oneOf`, `allOf`, `additionalProperties` (a record's values) and
 * `$defs`. A `$ref` is not followed: its target is in `$defs`, which is walked.
 *
 * ⚠️ Pass it `z.toJSONSchema(schema, { io: 'input' })` for a schema with a transform (the contract's
 * ids lower-case themselves): the output side of a transform has no JSON Schema.
 */
export function schemaPropertyNames(schema: unknown): Set<string> {
  const names = new Set<string>();
  eachProperty(schema, (name) => names.add(name));
  return names;
}

/** The schema of every property called `name`, at any depth, in the order met. */
export function schemaPropertiesNamed(schema: unknown, name: string): unknown[] {
  const found: unknown[] = [];
  eachProperty(schema, (each, property) => {
    if (each === name) found.push(property);
  });
  return found;
}

/** Every key of every object in `value`, at any depth, through arrays and nested objects. */
export function valueKeys(value: unknown): Set<string> {
  const keys = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!isObject(node)) return;
    for (const [key, member] of Object.entries(node)) {
      keys.add(key);
      walk(member);
    }
  };
  walk(value);
  return keys;
}

/**
 * Every node of a JSON Schema, at ANY depth, for which `test` holds, with the path to it. Unlike
 * `schemaPropertyNames` it walks every member, so a node inside a nullable's `anyOf` or a list's
 * `items` is found too.
 */
export function schemaNodesWhere(schema: unknown, test: (node: Json) => boolean): string[] {
  const paths: string[] = [];
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((member, index) => walk(member, `${path}[${index}]`));
      return;
    }
    if (!isObject(node)) return;
    if (test(node)) paths.push(path);
    for (const [key, member] of Object.entries(node)) walk(member, `${path}.${key}`);
  };
  walk(schema, '$');
  return paths;
}

/** Every node that holds `keyword` (`propertyNames` finds the records). */
export const schemaNodesWith = (schema: unknown, keyword: string) =>
  schemaNodesWhere(schema, (node) => keyword in node);

/**
 * **A string a person types**: a `string` node with no `format` (an id, a day), no `pattern` (a
 * hide token), no `enum` and no `const`. The control-character table holds every input that has one.
 */
export const isFreeText = (node: Json) =>
  node.type === 'string' &&
  !('format' in node || 'pattern' in node || 'enum' in node || 'const' in node);

/** A node that is an id: a `uuid` string (`lowerCaseUuidSchema`, `uuidSchema`). */
export const isUuidNode = (node: Json) => node.type === 'string' && node.format === 'uuid';

/**
 * Whether a schema ACCEPTS, at any depth, a node for which `test` holds (its input side). The
 * control-character table's discovery (`isFreeText`) and the id-case exemption (`isUuidNode`) read it.
 */
export const inputHas = (schema: z.ZodType, test: (node: Json) => boolean) =>
  schemaNodesWhere(z.toJSONSchema(schema, { io: 'input' }), test).length > 0;

/** Whether `value` is a uuid, in either case: the app's one validator (`../id.ts`), never a second. */
export const isUuid = (value: string) => uuidSchema.safeParse(value).success;

/** Every uuid in a value, at any depth, in the order met (either case). */
export function uuidsIn(value: unknown): string[] {
  if (typeof value === 'string') return isUuid(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(uuidsIn);
  if (isObject(value)) return Object.values(value).flatMap(uuidsIn);
  return [];
}

/**
 * **A value's key paths** (chunk 0 PR 7b, P48): every key of every object in `value`, as a path
 * from the root, an array being one segment `[]` whatever the index (`workouts[].items[].rows`).
 * The completeness control of the pending fixtures' render proof reads it, so a key reused at a new
 * path is a new path.
 */
export function valuePaths(value: unknown): Set<string> {
  const paths = new Set<string>();
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((member) => walk(member, `${path}[]`));
      return;
    }
    if (!isObject(node)) return;
    for (const [key, member] of Object.entries(node)) {
      const at = path ? `${path}.${key}` : key;
      paths.add(at);
      walk(member, at);
    }
  };
  walk(value, '');
  return paths;
}

/** Whether `path` is one of `listed` or lies below one (`a.b[].c` lies below `a.b`). */
export const isPathCovered = (path: string, listed: readonly string[]) =>
  listed.some((l) => path === l || path.startsWith(`${l}.`) || path.startsWith(`${l}[]`));

/**
 * **`value` with the keys at `paths` removed** (P48), paths in `valuePaths`' form. A copy: `value`
 * is not changed. By path, not by key name, because a name can mean two things (`days` is both an
 * athlete's weekdays and a week draft's).
 */
export function withoutPaths<T>(value: T, paths: readonly string[]): T {
  const walk = (node: unknown, path: string): unknown => {
    if (Array.isArray(node)) return node.map((member) => walk(member, `${path}[]`));
    if (!isObject(node)) return node;
    return Object.fromEntries(
      Object.entries(node).flatMap(([key, member]) => {
        const at = path ? `${path}.${key}` : key;
        return paths.includes(at) ? [] : [[key, walk(member, at)]];
      }),
    );
  };
  return walk(value, '') as T;
}
