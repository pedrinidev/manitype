import { ROLES } from '@manitype/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import { requireRole } from '../../plugins/session.js';
import type { AdminService } from './service.js';

const Page = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
const ResourceParams = z.object({ resource: z.string().regex(/^[a-z]+$/) });
const ResourceIdParams = ResourceParams.extend({ id: z.string().min(1).max(64) });
const UuidParams = z.object({ id: z.uuid() });
const UpdateUserSchema = z
  .object({ status: z.enum(['active', 'suspended']).optional(), role: z.enum(ROLES).optional() })
  .strict()
  .refine((v) => v.status !== undefined || v.role !== undefined, 'nothing_to_update');
const ReviewSchema = z.object({ decision: z.enum(['approve', 'reject']) }).strict();
const RevokeSchema = z.object({ reason: z.string().trim().min(3).max(200) }).strict();

/**
 * Panel de administración. Permisos (docs/modules.md):
 * editor → contenido; admin → + usuarios, juegos, idiomas, reportes, certificados;
 * superadmin → + roles y configuración general.
 */
export function registerAdminRoutes(app: FastifyInstance, admin: AdminService): void {
  app.get('/api/v1/admin/overview', async (request) => {
    requireRole(request, 'editor');
    return { overview: await admin.overview() };
  });

  // ---------------------------------------------------------- Usuarios
  app.get('/api/v1/admin/users', async (request) => {
    requireRole(request, 'admin');
    const { q, limit, offset } = parse(Page, request.query);
    return admin.users(q, limit, offset);
  });

  app.patch('/api/v1/admin/users/:id', async (request, reply) => {
    const actor = requireRole(request, 'admin');
    const { id } = parse(UuidParams, request.params);
    await admin.updateUser(actor, id, parse(UpdateUserSchema, request.body));
    return reply.status(204).send();
  });

  // ---------------------------------------------------------- Reportes
  app.get('/api/v1/admin/reports/results', async (request) => {
    requireRole(request, 'admin');
    const { limit, offset } = parse(Page, request.query);
    return { items: await admin.flaggedResults(limit, offset) };
  });

  app.post('/api/v1/admin/reports/results/:id', async (request, reply) => {
    const actor = requireRole(request, 'admin');
    const { id } = parse(UuidParams, request.params);
    await admin.reviewResult(actor, id, parse(ReviewSchema, request.body).decision);
    return reply.status(204).send();
  });

  app.get('/api/v1/admin/reports/security', async (request) => {
    requireRole(request, 'admin');
    const { limit, offset } = parse(Page, request.query);
    return { items: await admin.securityEvents(limit, offset) };
  });

  app.get('/api/v1/admin/audit', async (request) => {
    requireRole(request, 'admin');
    const { limit, offset } = parse(Page, request.query);
    return { items: await admin.audit(limit, offset) };
  });

  // ---------------------------------------------------------- Certificados
  app.get('/api/v1/admin/certificates', async (request) => {
    requireRole(request, 'admin');
    const { q, limit, offset } = parse(Page, request.query);
    return { items: await admin.certificates(q, limit, offset) };
  });

  app.post('/api/v1/admin/certificates/:id/revoke', async (request, reply) => {
    const actor = requireRole(request, 'admin');
    const { id } = parse(UuidParams, request.params);
    await admin.revokeCertificate(actor, id, parse(RevokeSchema, request.body).reason);
    return reply.status(204).send();
  });

  // ---------------------------------------------------------- Configuración general
  app.get('/api/v1/admin/settings', async (request) => {
    requireRole(request, 'superadmin');
    return { settings: await admin.settings() };
  });

  app.put('/api/v1/admin/settings', async (request) => {
    const actor = requireRole(request, 'superadmin');
    const body = parse(z.record(z.string(), z.unknown()), request.body);
    return { settings: await admin.updateSettings(actor, body) };
  });

  // ---------------------------------------------------------- Contenido (CRUD genérico)
  app.get('/api/v1/admin/content/:resource', async (request) => {
    const actor = requireRole(request, 'editor');
    const def = admin.resource(parse(ResourceParams, request.params).resource, actor);
    const { q, limit, offset } = parse(Page, request.query);
    const filters = Object.fromEntries(
      Object.entries(request.query as Record<string, unknown>).filter(([k, v]) => k in def.filters && typeof v === 'string'),
    ) as Record<string, string>;
    return admin.list(def, { q, filters, limit, offset });
  });

  app.get('/api/v1/admin/content/:resource/:id', async (request) => {
    const actor = requireRole(request, 'editor');
    const params = parse(ResourceIdParams, request.params);
    return { item: await admin.get(admin.resource(params.resource, actor), params.id) };
  });

  app.post('/api/v1/admin/content/:resource', async (request, reply) => {
    const actor = requireRole(request, 'editor');
    const def = admin.resource(parse(ResourceParams, request.params).resource, actor);
    return reply.status(201).send({ item: await admin.create(def, request.body, actor) });
  });

  app.patch('/api/v1/admin/content/:resource/:id', async (request) => {
    const actor = requireRole(request, 'editor');
    const params = parse(ResourceIdParams, request.params);
    return { item: await admin.update(admin.resource(params.resource, actor), params.id, request.body, actor) };
  });

  app.delete('/api/v1/admin/content/:resource/:id', async (request, reply) => {
    const actor = requireRole(request, 'editor');
    const params = parse(ResourceIdParams, request.params);
    await admin.remove(admin.resource(params.resource, actor), params.id, actor);
    return reply.status(204).send();
  });
}
