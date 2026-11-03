import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validation.js';
import { requireUser } from '../../plugins/session.js';
import type { CertificatesService } from './service.js';

const IssueSchema = z.object({ resultId: z.uuid() }).strict();
const CodeParams = z.object({ code: z.string().regex(/^MT-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/) });

export function registerCertificateRoutes(app: FastifyInstance, certificates: CertificatesService): void {
  app.get('/api/v1/me/certificates', async (request) => {
    const user = requireUser(request);
    return certificates.mine(user.id);
  });

  app.post('/api/v1/me/certificates', async (request, reply) => {
    const user = requireUser(request);
    const { resultId } = parse(IssueSchema, request.body);
    return reply.status(201).send({ certificate: await certificates.issue(user.id, resultId) });
  });

  app.get('/api/v1/certificates/:code', async (request) => {
    const { code } = parse(CodeParams, request.params);
    return { certificate: await certificates.verify(code) };
  });
}
