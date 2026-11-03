/**
 * Adaptador de base de datos (ADR-004). Misma interfaz para PostgreSQL (pg)
 * y PostgreSQL embebido (PGlite). Todas las consultas son parametrizadas.
 * Dentro de una transacción se debe usar SIEMPRE el objeto `tx` recibido.
 */
import pg from 'pg';

export type Row = Record<string, unknown>;

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

export interface Queryable {
  query<T = Row>(text: string, params?: readonly unknown[]): Promise<QueryResult<T>>;
  /** Ejecuta SQL con varias sentencias y sin parámetros (migraciones). */
  exec(sql: string): Promise<void>;
}

export interface Db extends Queryable {
  readonly driver: 'pg' | 'pglite';
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const NUMERIC_OID = 1700;
const INT8_OID = 20;
const DATE_OID = 1082;

// ------------------------------------------------------------------ pg
function wrapPgClient(client: pg.PoolClient | pg.Pool): Queryable {
  return {
    async query<T>(text: string, params: readonly unknown[] = []) {
      const result = await client.query(text, params as unknown[]);
      return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length };
    },
    async exec(sql: string) {
      await client.query(sql);
    },
  };
}

export function createPgDb(connectionString: string): Db {
  pg.types.setTypeParser(NUMERIC_OID, (v: string) => Number.parseFloat(v));
  pg.types.setTypeParser(INT8_OID, (v: string) => Number(v));
  pg.types.setTypeParser(DATE_OID, (v: string) => v);
  const pool = new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: 30000 });
  const base = wrapPgClient(pool);
  return {
    driver: 'pg',
    query: base.query,
    exec: base.exec,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrapPgClient(client));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

// ------------------------------------------------------------------ PGlite
interface PgliteLike {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[]; affectedRows?: number }>;
  exec(sql: string): Promise<unknown>;
}

function wrapPglite(client: PgliteLike): Queryable {
  return {
    async query<T>(text: string, params: readonly unknown[] = []) {
      const result = await client.query<T>(text, params as unknown[]);
      return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
    },
    async exec(sql: string) {
      await client.exec(sql);
    },
  };
}

export async function createPgliteDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = await PGlite.create(dataDir, {
    parsers: {
      [NUMERIC_OID]: (v: string) => Number.parseFloat(v),
      [INT8_OID]: (v: string) => Number(v),
      [DATE_OID]: (v: string) => v,
    },
  });
  const base = wrapPglite(db as unknown as PgliteLike);
  return {
    driver: 'pglite',
    query: base.query,
    exec: base.exec,
    transaction: (fn) => db.transaction((tx) => fn(wrapPglite(tx as unknown as PgliteLike))),
    async close() {
      await db.close();
    },
  };
}

export async function createDb(options: { driver: 'pg' | 'pglite'; url?: string; dataDir?: string }): Promise<Db> {
  if (options.driver === 'pglite') return createPgliteDb(options.dataDir);
  if (!options.url) throw new Error('DATABASE_URL no definida');
  return createPgDb(options.url);
}

/** Serializa un valor para un parámetro `jsonb` (pg convierte arrays a arrays SQL). */
export function json(value: unknown): string {
  return JSON.stringify(value);
}
