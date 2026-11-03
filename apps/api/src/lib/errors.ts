/** Error de aplicación con código estable (el frontend lo traduce). */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, details?: unknown) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code = 'bad_request', details?: unknown): AppError => new AppError(400, code, details);
export const unauthorized = (code = 'unauthorized'): AppError => new AppError(401, code);
export const forbidden = (code = 'forbidden'): AppError => new AppError(403, code);
export const notFound = (code = 'not_found'): AppError => new AppError(404, code);
export const conflict = (code: string): AppError => new AppError(409, code);
export const gone = (code: string): AppError => new AppError(410, code);
export const unprocessable = (code: string, details?: unknown): AppError => new AppError(422, code, details);
