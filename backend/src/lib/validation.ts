import { z } from 'zod';
import { ServiceType, VehicleType } from '@prisma/client';

export const coordinates = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
};
export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 ()-]{7,17}$/, 'Enter a reachable phone number.');
export const email = z.email().trim().toLowerCase();
export const password = z
  .string()
  .min(12)
  .max(72)
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Maximum 72 UTF-8 bytes.');
export const registration = z
  .string()
  .trim()
  .min(3)
  .max(80)
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .pipe(z.string().min(3));
export const service = z.enum(ServiceType);
export const vehicle = z.enum(VehicleType);
export const reason = z.string().trim().min(8).max(500);
