import { z } from 'zod';

const passengerSchema = z.object({
  passengerName: z.string().trim().min(2).max(160),
  passengerPhone: z.string().trim().min(7).max(30).optional().nullable(),
  passengerIdNumber: z.string().trim().min(3).max(100).optional().nullable(),
  seatId: z.coerce.number().int().positive(),
});

export const createBookingSchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
  passengers: z.array(passengerSchema).min(1).max(10),
  holdToken: z.string().trim().min(16).max(200).optional(),
  contactPhone: z.string().trim().min(7).max(30).optional().nullable(),
});

export const createSeatHoldSchema = z.object({
  scheduleId: z.coerce.number().int().positive(),
  seatId: z.coerce.number().int().positive(),
});

export const releaseSeatHoldSchema = z.object({
  holdToken: z.string().trim().min(16).max(200),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export default { createBookingSchema, createSeatHoldSchema, releaseSeatHoldSchema, cancelBookingSchema };
