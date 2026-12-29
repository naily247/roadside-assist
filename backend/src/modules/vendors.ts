import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { db } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  coordinates,
  email,
  password,
  phone,
  registration,
  service,
  vehicle,
} from '../lib/validation.js';
import { identity, requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, parts: 3 },
});
const applySchema = z.object({
  ownerName: z.string().trim().min(2).max(100),
  email,
  password,
  name: z.string().trim().min(2).max(120),
  registrationNo: registration,
  phone,
  address: z.string().trim().min(5).max(250),
  ...coordinates,
  coverageKm: z.number().min(1).max(100),
  capacity: z.number().int().min(1).max(20),
  services: z
    .array(service)
    .min(1)
    .max(7)
    .refine((v) => new Set(v).size === v.length),
  vehicleTypes: z
    .array(vehicle)
    .min(1)
    .max(5)
    .refine((v) => new Set(v).size === v.length),
  attestation: z.literal(true),
});
export const vendorView = {
  id: true,
  name: true,
  registrationNo: true,
  phone: true,
  address: true,
  verification: true,
  accountStatus: true,
  reviewNote: true,
  reviewedAt: true,
  isDemo: true,
  branches: {
    select: {
      id: true,
      name: true,
      address: true,
      latitude: true,
      longitude: true,
      approved: true,
      coverageKm: true,
      availability: true,
      capacity: true,
      reserved: true,
      offerings: true,
    },
  },
  evidence: { select: { id: true, type: true, originalName: true, size: true, createdAt: true } },
  createdAt: true,
} as const;
router.post(
  '/apply',
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 8,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { message: 'Too many applications. Try later.' } },
  }),
  async (req, res) => {
    const input = applySchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 12);
    const account = await db.user.create({
      data: {
        name: input.ownerName,
        email: input.email,
        passwordHash,
        role: 'VENDOR',
        vendor: {
          create: {
            name: input.name,
            registrationNo: input.registrationNo,
            phone: input.phone,
            address: input.address,
            isDemo: env.DEMO_MODE,
            branches: {
              create: {
                name: 'Main service base',
                address: input.address,
                latitude: input.latitude,
                longitude: input.longitude,
                coverageKm: input.coverageKm,
                capacity: input.capacity,
                offerings: {
                  create: input.services.map((service) => ({
                    service,
                    vehicleTypes: input.vehicleTypes,
                  })),
                },
              },
            },
          },
        },
      },
      select: { id: true, email: true },
    });
    res
      .status(201)
      .json({
        account,
        message:
          'Application saved. Sign in to upload evidence. Approval is required before you can receive bookings.',
      });
  },
);
router.get('/me', requireAuth('VENDOR'), async (req, res) => {
  const vendor = await db.vendor.findUnique({
    where: { ownerId: identity(req).id },
    select: vendorView,
  });
  if (!vendor) throw new AppError(404, 'Provider profile not found.');
  res.json({ vendor });
});

function fileKind(data: Buffer): string | null {
  if (data.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'image/png';
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return 'image/jpeg';
  return null;
}
router.post('/me/evidence', requireAuth('VENDOR'), upload.single('file'), async (req, res) => {
  const type = z.enum(['IDENTITY', 'BUSINESS_REGISTRATION']).parse(req.body.type);
  if (!req.file) throw new AppError(400, 'Select a file.');
  const mimeType = fileKind(req.file.buffer);
  if (!mimeType || mimeType !== req.file.mimetype)
    throw new AppError(400, 'Use a PDF, PNG or JPEG file.');
  const vendor = await db.vendor.findUnique({ where: { ownerId: identity(req).id } });
  if (!vendor || vendor.verification !== 'PENDING')
    throw new AppError(409, 'Evidence can only be submitted for a pending application.');
  const storageKey = randomUUID();
  const dir = path.resolve(env.UPLOAD_DIR);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(dir, storageKey), req.file.buffer, { flag: 'wx', mode: 0o600 });
  try {
    const file = await db.$transaction(
      async (tx) => {
        const current = await tx.vendor.findUnique({ where: { id: vendor.id } });
        if (!current || current.verification !== 'PENDING')
          throw new AppError(409, 'Application is no longer pending.');
        // Deliberately one file per category; replacement/resubmission is a later verified workflow.
        return tx.evidence.create({
          data: {
            vendorId: vendor.id,
            type,
            storageKey,
            mimeType,
            originalName: path
              .basename(req.file!.originalname)
              .replace(/[\x00-\x1f]/g, '')
              .slice(0, 180),
            size: req.file!.size,
          },
          select: { id: true, type: true, originalName: true },
        });
      },
      { isolationLevel: 'Serializable' },
    );
    res.status(201).json({ evidence: file });
  } catch (error) {
    await unlink(path.join(dir, storageKey)).catch(() => undefined);
    throw error;
  }
});
router.get('/evidence/:id', requireAuth('VENDOR', 'ADMIN'), async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const file = await db.evidence.findUnique({
    where: { id },
    include: { vendor: { select: { ownerId: true } } },
  });
  const actor = identity(req);
  if (!file || (actor.role !== 'ADMIN' && file.vendor.ownerId !== actor.id))
    throw new AppError(404, 'Evidence not found.');
  // Serve only as an attachment and never expose disk paths or original filename headers.
  if (actor.role === 'ADMIN')
    await db.auditLog.create({
      data: {
        actorId: actor.id,
        action: 'EVIDENCE_ACCESSED',
        entityType: 'Evidence',
        entityId: file.id,
        details: {},
      },
    });
  const ext =
    file.mimeType === 'application/pdf' ? 'pdf' : file.mimeType === 'image/png' ? 'png' : 'jpg';
  res
    .type('application/octet-stream')
    .download(
      path.join(path.resolve(env.UPLOAD_DIR), file.storageKey),
      `evidence-${file.type.toLowerCase()}.${ext}`,
    );
});
router.patch('/me/availability', requireAuth('VENDOR'), async (req, res) => {
  const input = z
    .object({ branchId: z.uuid(), availability: z.enum(['ONLINE', 'OFFLINE']) })
    .parse(req.body);
  const user = identity(req);
  const result = await db.$transaction(
    async (tx) => {
      const branch = await tx.branch.findFirst({
        where: { id: input.branchId, vendor: { ownerId: user.id } },
        include: { vendor: true },
      });
      if (!branch) throw new AppError(404, 'Service base not found.');
      if (
        input.availability === 'ONLINE' &&
        (!branch.approved ||
          branch.vendor.verification !== 'APPROVED' ||
          branch.vendor.accountStatus !== 'ACTIVE')
      ) {
        throw new AppError(409, 'An approved, active provider is required before going online.');
      }
      if (input.availability === 'OFFLINE' && branch.reserved > 0)
        throw new AppError(409, 'An active booking must be resolved first.');
      return tx.branch.update({
        where: { id: branch.id },
        data: { availability: input.availability },
        select: { id: true, availability: true },
      });
    },
    { isolationLevel: 'Serializable' },
  );
  res.json({ branch: result });
});
router.get('/me/bookings', requireAuth('VENDOR'), async (req, res) => {
  // Customer contact and precise incident location are not exposed before a formal assignment.
  const bookings = await db.booking.findMany({
    where: { branch: { vendor: { ownerId: identity(req).id } }, status: 'CONFIRMED' },
    select: {
      reference: true,
      service: true,
      vehicleType: true,
      status: true,
      createdAt: true,
      branch: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ bookings });
});
export default router;
