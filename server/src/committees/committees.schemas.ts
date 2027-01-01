import { z } from "zod";

export const createCommitteeSchema = z.object({
  name: z.string().trim().min(3).max(140),
  description: z.string().trim().max(2000).optional().transform(value => value || null),
  committeeTypeCode: z.enum(["EVANGELISM","COMMUNICATION_INFORMATION","FRATERNITY_ECUMENISM","CULTURE","SOCIAL_COMMUNITY","RECREATION_SPORTS","STUDIES_PROJECTS","ADOLESCENTS","OTHER"]).nullable().optional()
});
export const updateCommitteeSchema = z.object({
  name: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().max(2000).optional().transform(value => value === undefined ? undefined : value || null),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  committeeTypeCode: z.enum(["EVANGELISM","COMMUNICATION_INFORMATION","FRATERNITY_ECUMENISM","CULTURE","SOCIAL_COMMUNITY","RECREATION_SPORTS","STUDIES_PROJECTS","ADOLESCENTS","OTHER"]).nullable().optional()
}).refine(value => Object.keys(value).length > 0, { message: "Indique pelo menos um campo." });
export const addCommitteeMemberSchema = z.object({
  participantId: z.string().uuid(),
  functionTitle: z.string().trim().max(100).optional().transform(value => value || null),
  isLeader: z.boolean().optional().default(false)
});
export const updateCommitteeMemberSchema = z.object({
  functionTitle: z.string().trim().max(100).optional().transform(value => value === undefined ? undefined : value || null),
  isLeader: z.boolean().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional()
}).refine(value => Object.keys(value).length > 0, { message: "Indique pelo menos um campo." });
export const listCommitteesSchema = z.object({
  q: z.string().trim().max(100).optional().default(""),
  status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).optional().default("ALL")
});
