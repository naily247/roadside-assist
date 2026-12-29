import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { db } from '../lib/db.js';
import { hash, reference } from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';
import { coordinates, phone, service, vehicle } from '../lib/validation.js';
import { findMatches } from './discovery.js';

const router = Router();
export const TERMS_VERSION = 'assistance-request-v1';
const bookingSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone,
  vehicleType: vehicle,
  service,
  ...coordinates,
  landmark: z.string().trim().max(200).optional(),
  registrationNo: z.string().trim().max(30).optional(),
  description: z.string().trim().max(500).optional(),
  branchId: z.uuid().optional(),
  locationConfirmed: z.literal(true),
  termsAccepted: z.literal(true),
});
export const bookingView = {
  reference: true,
  service: true,
  vehicleType: true,
  status: true,
  latitude: true,
  longitude: true,
  landmark: true,
  termsVersion: true,
  createdAt: true,
  confirmedAt: true,
  cancelledAt: true,
  branch: { select: { name: true, vendor: { select: { name: true, isDemo: true } } } },
  events: { orderBy: { createdAt: 'asc' as const }, select: { status: true, createdAt: true } },
} as const;
function guestHash(raw: unknown) {
  const candidate = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .safeParse(raw);
  if (!candidate.success) throw new AppError(401, 'A valid guest access key is required.');
  return hash(candidate.data);
}
router.post(
  '/',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { message: 'Too many requests. Try again later.' } },
  }),
  async (req, res) => {
    const input = bookingSchema.parse(req.body);
    const guestTokenHash = guestHash(req.get('x-guest-key'));
    const requestHash = hash(JSON.stringify(input));
    const existing = async () => {
      const record = await db.booking.findUnique({
        where: { guestTokenHash },
        select: { ...bookingView, requestHash: true, guestExpiresAt: true },
      });
      if (!record) return null;
      if (record.guestExpiresAt <= new Date())
        throw new AppError(410, 'The access key has expired.');
      if (record.requestHash !== requestHash)
        throw new AppError(409, 'This access key is already tied to another request.');
      const { requestHash: _hash, guestExpiresAt: _expires, ...view } = record;
      return view;
    };
    const prior = await existing();
    if (prior) {
      res.json({ booking: prior, replay: true });
      return;
    }
    try {
      const booking = await db.$transaction(
        async (tx) => {
          const candidates = await findMatches(tx, input);
          const choice = candidates[0];
          if (!choice)
            throw new AppError(
              409,
              'No eligible provider is available for this location and service.',
            );
          return tx.booking.create({
            data: {
              reference: reference(),
              guestTokenHash,
              requestHash,
              guestExpiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
              name: input.name,
              phone: input.phone,
              vehicleType: input.vehicleType,
              service: input.service,
              latitude: input.latitude,
              longitude: input.longitude,
              landmark: input.landmark,
              registrationNo: input.registrationNo,
              description: input.description,
              branchId: choice.branchId,
              termsVersion: TERMS_VERSION,
              events: {
                create: {
                  status: 'REQUESTED',
                  note: 'Guest request received; awaiting administrator review.',
                },
              },
            },
            select: bookingView,
          });
        },
        { isolationLevel: 'Serializable' },
      );
      res.status(201).json({ booking });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2002', 'P2034'].includes(error.code)
      ) {
        const replay = await existing();
        if (replay) {
          res.json({ booking: replay, replay: true });
          return;
        }
      }
      throw error;
    }
  },
);
router.get('/guest', async (req, res) => {
  // Recover a submitted reference after a lost response using the same scoped key.
  const record = await db.booking.findFirst({
    where: {
      guestTokenHash: guestHash(req.get('x-guest-key')),
      guestExpiresAt: { gt: new Date() },
    },
    select: bookingView,
  });
  if (!record) throw new AppError(404, 'No request found for this key, or access has expired.');
  res.json({ booking: record });
});
router.get('/guest/:reference', async (req, res) => {
  const record = await db.booking.findFirst({
    where: {
      reference: req.params.reference as string,
      guestTokenHash: guestHash(req.get('x-guest-key')),
      guestExpiresAt: { gt: new Date() },
    },
    select: bookingView,
  });
  if (!record) throw new AppError(404, 'Booking not found or access has expired.');
  res.json({ booking: record });
});
router.post('/guest/:reference/cancel', async (req, res) => {
  const guestTokenHash = guestHash(req.get('x-guest-key'));
  const result = await db.$transaction(
    async (tx) => {
      const record = await tx.booking.findFirst({
        where: {
          reference: req.params.reference as string,
          guestTokenHash,
          guestExpiresAt: { gt: new Date() },
        },
      });
      if (!record) throw new AppError(404, 'Booking not found or access has expired.');
      if (record.status === 'CANCELLED')
        return tx.booking.findUniqueOrThrow({ where: { id: record.id }, select: bookingView });
      if (record.status === 'CONFIRMED' && record.branchId) {
        const released = await tx.branch.updateMany({
          where: { id: record.branchId, reserved: { gt: 0 } },
          data: { reserved: { decrement: 1 } },
        });
        if (released.count !== 1)
          throw new AppError(409, 'Reservation requires administrator review.');
      }
      return tx.booking.update({
        where: { id: record.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          events: { create: { status: 'CANCELLED', note: 'Guest cancelled before dispatch.' } },
        },
        select: bookingView,
      });
    },
    { isolationLevel: 'Serializable' },
  );
  res.json({ booking: result });
});
export default router;
