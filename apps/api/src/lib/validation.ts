import type { z } from 'zod';
import { badRequest } from './errors.js';

/** Valida con zod y convierte los fallos en un error 400 con detalle por campo. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw badRequest(
      'validation_error',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message, code: issue.code })),
    );
  }
  return result.data;
}
