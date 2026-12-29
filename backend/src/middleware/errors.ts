import type { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../lib/errors.js';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res
      .status(400)
      .json({
        error: {
          code: 'VALIDATION',
          message: 'Please check the submitted details.',
          fields: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
        },
      });
    return;
  }
  if (error instanceof AppError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof multer.MulterError) {
    res
      .status(400)
      .json({ error: { code: 'UPLOAD', message: 'Upload one supported file up to 5 MB.' } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    res
      .status(409)
      .json({
        error: { code: 'DUPLICATE', message: 'A record with these details already exists.' },
      });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
    res
      .status(409)
      .json({ error: { code: 'RETRY', message: 'The record changed. Refresh and try again.' } });
    return;
  }
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    res.status(400).json({ error: { code: 'INVALID_BODY', message: 'Invalid request body.' } });
    return;
  }
  // Do not log request bodies, tokens, SQL arguments or customer data.
  console.error('Unhandled request error:', error?.code ?? error?.name ?? 'Unknown');
  res
    .status(500)
    .json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
};
