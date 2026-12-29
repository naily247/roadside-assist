import type { Request, RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { db } from '../lib/db.js';
import { hash } from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';

export type Identity = { id: string; name: string; email: string; role: Role };
export function identity(req: Request): Identity {
  const user = (req as Request & { identity?: Identity }).identity;
  if (!user) throw new AppError(401, 'Please sign in.', 'UNAUTHENTICATED');
  return user;
}
export const requireAuth =
  (...roles: Role[]): RequestHandler =>
  async (req, _res, next) => {
    const raw = req.cookies?.roadside_session;
    if (typeof raw !== 'string') throw new AppError(401, 'Please sign in.', 'UNAUTHENTICATED');
    const session = await db.session.findUnique({
      where: { tokenHash: hash(raw) },
      include: { user: true },
    });
    if (!session || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') {
      throw new AppError(401, 'Your session is no longer valid.', 'UNAUTHENTICATED');
    }
    if (roles.length && !roles.includes(session.user.role))
      throw new AppError(403, 'Access denied.', 'FORBIDDEN');
    const { id, name, email, role } = session.user;
    (req as Request & { identity: Identity }).identity = { id, name, email, role };
    next();
  };
