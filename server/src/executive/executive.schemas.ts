import { z } from "zod";

export const createExecutiveAppointmentSchema = z.object({
  participantId: z.string().uuid(),
  positionCode: z.enum(["VICE_DIRECTOR", "SECRETARY", "TREASURER", "EXECUTIVE_MEMBER"]),
  positionTitle: z.string().trim().min(2).max(120).optional(),
  startDate: z.string().date().optional(),
  endDate: z.string().date().nullable().optional()
}).superRefine((value, context) => {
  if (value.endDate && value.startDate && value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "A data de fim não pode anteceder a data de início." });
  }
  if (value.positionCode === "EXECUTIVE_MEMBER" && !value.positionTitle) {
    context.addIssue({ code: "custom", path: ["positionTitle"], message: "Indique o cargo no Executivo." });
  }
});
