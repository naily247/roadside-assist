import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { db } from '../lib/db.js';
import { hash, token } from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';
import { email, password } from '../lib/validation.js';
import { identity, requireAuth } from '../middleware/auth.js';
const router = Router();
const maxAge = 8 * 60 * 60 * 1000;
const cookie = { httpOnly: true, sameSite: 'strict' as const, secure: false, path: '/' };
const dummyHash = bcrypt.hashSync('unavailable-credential', 12);

router.post(
  '/login',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { message: 'Too many attempts. Try again later.' } },
  }),
  async (req, res) => {
    const input = z.object({ email, password }).parse(req.body);
    const user = await db.user.findUnique({ where: { email: input.email } });
    const valid = await bcrypt.compare(input.password, user?.passwordHash ?? dummyHash);
    if (!user || !valid || user.status !== 'ACTIVE')
      throw new AppError(401, 'Incorrect email or password.');
    const raw = token();
    await db.session.create({
      data: { tokenHash: hash(raw), userId: user.id, expiresAt: new Date(Date.now() + maxAge) },
    });
    if (typeof req.cookies?.roadside_session === 'string')
      await db.session.deleteMany({ where: { tokenHash: hash(req.cookies.roadside_session) } });
    res
      .cookie('roadside_session', raw, { ...cookie, maxAge })
      .json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  },
);
router.get('/me', requireAuth(), (req, res) => {
  res.json({ user: identity(req) });
});
router.post('/logout', async (req, res) => {
  if (typeof req.cookies?.roadside_session === 'string')
    await db.session.deleteMany({ where: { tokenHash: hash(req.cookies.roadside_session) } });
  res.clearCookie('roadside_session', cookie).status(204).end();
});
export default router;
