/**
 * Repositorio CRUD genérico. Los identificadores SQL (tabla/columnas) provienen
 * exclusivamente de las definiciones en resources.ts; los valores siempre van
 * como parámetros.
 */
import { z } from 'zod';
import type { Queryable } from '../../db/adapter.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { parse } from '../../lib/validation.js';
import { idColumn, type ResourceDef } from './resources.js';

function selectList(def: ResourceDef): string {
  const fieldColumns = Object.entries(def.fields).map(([key, f]) => `${f.column} AS "${key}"`);
  return [...def.readonly.map((c) => `${c} AS "${toCamel(c)}"`), ...fieldColumns].join(', ');
}

function toCamel(column: string): string {
  return column.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

export function createSchema(def: ResourceDef) {
  return z.object(Object.fromEntries(Object.entries(def.fields).map(([k, f]) => [k, f.schema]))).strict();
}

export function updateSchema(def: ResourceDef) {
  return createSchema(def).partial();
}

function toColumns(def: ResourceDef, values: Record<string, unknown>): { columns: string[]; params: unknown[]; casts: string[] } {
  const columns: string[] = [];
  const params: unknown[] = [];
  const casts: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    const field = def.fields[key];
    if (!field || value === undefined) continue;
    columns.push(field.column);
    params.push(field.json ? JSON.stringify(value) : value);
    casts.push(field.json ? '::jsonb' : '');
  }
  return { columns, params, casts };
}

function translateDbError(error: unknown): never {
  if (error instanceof Error) {
    if (/duplicate key|unique constraint/i.test(error.message)) throw conflict('duplicate_value');
    if (/foreign key/i.test(error.message)) throw badRequest('invalid_reference');
    if (/check constraint|violates/i.test(error.message)) throw badRequest('constraint_violation');
  }
  throw error;
}

export interface ListOptions {
  q?: string;
  filters: Record<string, string>;
  limit: number;
  offset: number;
}

export async function listRows(q: Queryable, def: ResourceDef, options: ListOptions) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (options.q && def.searchColumns.length > 0) {
    params.push(`%${options.q.replace(/[%_\\]/g, '\\$&')}%`);
    where.push(`(${def.searchColumns.map((c) => `${c}::text ILIKE $${params.length}`).join(' OR ')})`);
  }
  for (const [param, column] of Object.entries(def.filters)) {
    const value = options.filters[param];
    if (value === undefined || value === '') continue;
    params.push(value);
    where.push(`${column}::text = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = await q.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${def.table} ${whereSql}`, params);
  params.push(options.limit, options.offset);
  const { rows } = await q.query(
    `SELECT ${selectList(def)} FROM ${def.table} ${whereSql} ORDER BY ${def.orderBy} LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { items: rows, total: total.rows[0]?.n ?? 0 };
}

export async function getRow(q: Queryable, def: ResourceDef, id: string) {
  const { rows } = await q.query(`SELECT ${selectList(def)} FROM ${def.table} WHERE ${idColumn(def)}::text = $1`, [id]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function insertRow(q: Queryable, def: ResourceDef, body: unknown, actorId: string) {
  const values = parse(createSchema(def), body) as Record<string, unknown>;
  const { columns, params, casts } = toColumns(def, values);
  const byColumn = Object.fromEntries(
    Object.entries(values).flatMap(([key, value]) => (def.fields[key] && value !== undefined ? [[def.fields[key].column, value]] : [])),
  );
  const extra = def.onCreate?.(byColumn, actorId) ?? {};
  for (const [column, value] of Object.entries(extra)) {
    columns.push(column);
    params.push(value);
    casts.push('');
  }
  const placeholders = params.map((_, i) => `$${i + 1}${casts[i]}`);
  try {
    const { rows } = await q.query<{ id: string }>(
      `INSERT INTO ${def.table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING ${idColumn(def)}::text AS id`,
      params,
    );
    return getRow(q, def, rows[0]!.id);
  } catch (error) {
    translateDbError(error);
  }
}

export async function updateRow(q: Queryable, def: ResourceDef, id: string, body: unknown) {
  const values = parse(updateSchema(def), body) as Record<string, unknown>;
  const { columns, params, casts } = toColumns(def, values);
  if (columns.length === 0) throw badRequest('nothing_to_update');
  const sets = columns.map((c, i) => `${c} = $${i + 1}${casts[i]}`);
  params.push(id);
  try {
    const { rowCount } = await q.query(`UPDATE ${def.table} SET ${sets.join(', ')} WHERE ${idColumn(def)}::text = $${params.length}`, params);
    if (rowCount === 0) throw notFound();
  } catch (error) {
    translateDbError(error);
  }
  return { row: await getRow(q, def, id), changed: Object.keys(values) };
}

export async function deleteRow(q: Queryable, def: ResourceDef, id: string): Promise<void> {
  try {
    const { rowCount } = await q.query(`DELETE FROM ${def.table} WHERE ${idColumn(def)}::text = $1`, [id]);
    if (rowCount === 0) throw notFound();
  } catch (error) {
    translateDbError(error);
  }
}
