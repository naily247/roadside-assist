import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import auth from './modules/auth.js';
import vendors from './modules/vendors.js';
import discovery from './modules/discovery.js';
import bookings from './modules/bookings.js';
import admin from './modules/admin.js';
import { env } from './config/env.js';
import { db } from './lib/db.js';
import { errorHandler } from './middleware/errors.js';
import { AppError } from './lib/errors.js';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '100kb' }), cookieParser());
app.use(
  '/api',
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { message: 'Too many requests. Try again shortly.' } },
  }),
);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (req.get('origin') !== env.APP_ORIGIN)
      return next(new AppError(403, 'Request origin not allowed.'));
  }
  next();
});
app.get('/api/health', async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ status: 'ok', demo: env.DEMO_MODE });
});
app.use('/api/auth', auth);
app.use('/api/vendors', vendors);
app.use('/api/providers', discovery);
app.use('/api/bookings', bookings);
app.use('/api/admin', admin);
app.use((_req, _res, next) => next(new AppError(404, 'Not found.')));
app.use(errorHandler);
