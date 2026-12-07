/** JSON Schema validation of the inputs (SPEC 2 and 5) against docs/layout/schema. */
import Ajv, { type ErrorObject } from 'ajv';
import pageSchema from '../../../docs/layout/schema/page.schema.json';
import layoutSchema from '../../../docs/layout/schema/layout.schema.json';
import type { Layout, Page } from './types';

const ajv = new Ajv({ allErrors: false, strict: true, allowUnionTypes: true });
const validatePage = ajv.compile<Page>(pageSchema);
const validateLayout = ajv.compile<Layout>(layoutSchema);

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

function describe(errors: ErrorObject[] | null | undefined): string {
  const first = errors?.[0];
  if (!first) return 'does not match the schema';
  return `${first.instancePath || '/'} ${first.message ?? 'is invalid'}`;
}

export function parsePage(value: unknown): Parsed<Page> {
  return validatePage(value) ? { ok: true, value } : { ok: false, message: describe(validatePage.errors) };
}

export function parseLayout(value: unknown): Parsed<Layout> {
  return validateLayout(value) ? { ok: true, value } : { ok: false, message: describe(validateLayout.errors) };
}
