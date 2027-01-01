import { z } from "zod";

const date = z.string().date().nullable().optional();
export const createProjectSchema = z.object({
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().max(4000).nullable().optional(),
  objectives: z.string().trim().max(4000).nullable().optional(),
  coordinatorParticipantId: z.string().uuid(),
  startDate: date,
  endDate: date
}).superRefine((value, context) => {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "A data de fim não pode anteceder a data de início." });
  }
});
export const updateProjectSchema = z.object({
  name: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  objectives: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(["PLANNED", "ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]).optional(),
  startDate: date,
  endDate: date
}).refine(value => Object.keys(value).length > 0, { message: "Indique pelo menos um campo." }).superRefine((value, context) => {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "A data de fim não pode anteceder a data de início." });
  }
});
export const addProjectMemberSchema = z.object({ participantId: z.string().uuid() });
export const listProjectsSchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  status: z.enum(["ALL", "PLANNED", "ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]).optional().default("ALL")
});
