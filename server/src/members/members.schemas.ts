import { isEligibleYouthBirthDate, youthAgeValidationMessage } from "../shared/youth-age";
import { z } from "zod";

const optionalEmail = z.union([z.string().trim().email().max(254), z.literal("")]).optional()
  .transform((value) => value === undefined ? undefined : value ? value.toLowerCase() : null);
const optionalPhone = z.union([z.string().trim().max(40), z.literal("")]).optional()
  .transform((value) => value === undefined ? undefined : value || null);

export const createParticipantSchema = z.object({
  fullName: z.string().trim().min(3).max(160),
  birthDate: z.string().date().refine(isEligibleYouthBirthDate, { message: youthAgeValidationMessage }),
  email: optionalEmail,
  phone: optionalPhone,
  joinedAt: z.string().datetime().optional()
});

export const updateParticipantSchema = z.object({
  fullName: z.string().trim().min(3).max(160).optional(),
  birthDate: z.string().date().refine(isEligibleYouthBirthDate, { message: youthAgeValidationMessage }).optional(),
  email: optionalEmail,
  phone: optionalPhone,
  status: z.enum(["ACTIVE", "INACTIVE"]).optional()
}).refine((value) => Object.keys(value).length > 0, { message: "Indique pelo menos um campo para actualizar." });

export const listParticipantsSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).optional().default("ALL"),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20)
});

export const createAccountSchema = z.object({
  email: z.string().trim().email().max(254).transform(value => value.toLowerCase()),
  temporaryPassword: z.string().min(12).max(128)
});
