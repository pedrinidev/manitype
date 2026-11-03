/**
 * Utilidades criptográficas basadas en el módulo nativo de Node (sin dependencias).
 * Contraseñas: scrypt (N = 2^cost, r = 8, p = 1), sal aleatoria de 16 bytes.
 * Formato almacenado: scrypt$<cost>$<r>$<p>$<salt b64>$<hash b64>
 */
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const KEY_LENGTH = 64;
const BLOCK_SIZE = 8;
const PARALLELISM = 1;

function scryptAsync(password: string, salt: Buffer, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

function optionsFor(cost: number, r: number, p: number): ScryptOptions {
  const N = 2 ** cost;
  return { N, r, p, maxmem: 256 * N * r };
}

export async function hashPassword(password: string, cost: number): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, optionsFor(cost, BLOCK_SIZE, PARALLELISM));
  return ['scrypt', cost, BLOCK_SIZE, PARALLELISM, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, cost, r, p, salt, hash] = parts as [string, string, string, string, string, string];
  const expected = Buffer.from(hash, 'base64');
  const key = await scryptAsync(password, Buffer.from(salt, 'base64'), optionsFor(Number(cost), Number(r), Number(p)));
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export function needsRehash(stored: string, cost: number): boolean {
  return stored.split('$')[1] !== String(cost);
}

/** Hash ficticio para igualar tiempos cuando el usuario no existe. */
let dummyHash: Promise<string> | null = null;
export function getDummyHash(cost: number): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'), cost);
  return dummyHash;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Código legible sin caracteres ambiguos, p. ej. `MT-7KQ2-X9PA`. */
export function readableCode(prefix: string, groups = 2, groupLength = 4): string {
  const chunks = Array.from({ length: groups }, () =>
    Array.from({ length: groupLength }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(''),
  );
  return [prefix, ...chunks].join('-');
}

export function randomSeedInt(): number {
  return randomInt(0x7fffffff);
}
