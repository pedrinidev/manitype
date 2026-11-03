/**
 * Servidor de archivos estáticos para el build de la web (producción).
 * Sustituye a @fastify/static (ADR-009): rutas normalizadas dentro de la carpeta,
 * caché inmutable para /assets y fallback SPA a index.html.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { FastifyInstance } from 'fastify';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

async function fileExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export function registerStatic(app: FastifyInstance, distDir: string): void {
  const root = resolve(distDir);
  const indexFile = join(root, 'index.html');

  app.setNotFoundHandler(async (request, reply) => {
    const url = request.url.split('?')[0] ?? '/';
    if (request.method !== 'GET' && request.method !== 'HEAD') return reply.status(404).send({ error: { code: 'not_found' } });
    if (url.startsWith('/api') || url.startsWith('/ws')) return reply.status(404).send({ error: { code: 'not_found' } });

    let decoded: string;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      return reply.status(400).send({ error: { code: 'bad_request' } });
    }
    const candidate = resolve(root, `.${normalize(decoded)}`);
    const inside = candidate === root || candidate.startsWith(root + sep);
    let file = inside && (await fileExists(candidate)) ? candidate : null;
    if (!file && !extname(decoded)) file = indexFile;
    if (!file) return reply.status(404).send({ error: { code: 'not_found' } });

    const isAsset = file.includes(`${sep}assets${sep}`);
    reply.header('Content-Type', MIME[extname(file)] ?? 'application/octet-stream');
    reply.header('Cache-Control', isAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
    return reply.send(createReadStream(file));
  });
}
