/**
 * **The one deep walker** for the contract's key proofs (Beta 1 chunk 0 plan, PR 2): the property
 * names a JSON Schema declares at any depth, and the keys a value holds at any depth. The read-shape
 * proof, the strip test and any later "no shape names X" check read these, never a walker of their
 * own. Test support only: nothing in the app imports it.
 */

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
