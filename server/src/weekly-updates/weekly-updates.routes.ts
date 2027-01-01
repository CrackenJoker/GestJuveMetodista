import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { Committee, CommitteeMember, OrganizationParticipant, Project, ProjectMember } from "../models";
import { sequelize } from "../config/database";

export const weeklyUpdatesRouter = Router();
weeklyUpdatesRouter.use(authenticate);

const bodyFields = z.object({
  sourceType: z.enum(["COMMITTEE", "PROJECT"]),
  sourceId: z.string().uuid(),
  periodStart: z.string().date(),
  periodEnd: z.string().date(),
  activities: z.string().trim().min(10).max(10000),
  results: z.string().trim().min(3).max(5000),
  difficulties: z.string().max(5000).nullable().optional(),
  nextSteps: z.string().max(5000).nullable().optional()
});

const bodySchema = bodyFields.refine(v => v.periodEnd >= v.periodStart, { path: ["periodEnd"], message: "O fim do período deve ser posterior ao início." });

const updateSchema = z.object({
  activities: z.string().trim().min(10).max(10000).optional(),
  results: z.string().trim().min(3).max(5000).optional(),
  difficulties: z.string().max(5000).nullable().optional(),
  nextSteps: z.string().max(5000).nullable().optional()
}).refine(v => Object.keys(v).length > 0, { message: "Indique pelo menos um campo para actualizar." });

async function sourceExists(orgId: string, type: "COMMITTEE" | "PROJECT", id: string) {
  return type === "COMMITTEE"
    ? Boolean(await Committee.findOne({ where: { id, organizationId: orgId, status: "ACTIVE" }, attributes: ["id"] }))
    : Boolean(await Project.findOne({ where: { id, organizationId: orgId }, attributes: ["id"] }));
}

weeklyUpdatesRouter.get("/", requirePermission("weekly_updates.create"), async (req, res) => {
  try {
    const where: Record<string, unknown> = { organizationId: req.auth!.organizationId };
    if (req.query.status && req.query.status !== "ALL") where.status = req.query.status;
    if (!req.auth!.roles.some(r => ["DIRECTOR", "VICE_DIRECTOR"].includes(r))) where.createdBy = req.auth!.userId;
    const rows = await sequelize.models.WeeklyUpdate.findAll({ where, order: [["periodStart", "DESC"], ["createdAt", "DESC"]] });
    return res.json({ success: true, data: rows });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_UPDATES_LIST_FAILED", message: "Não foi possível carregar as actualizações." } });
  }
});

weeklyUpdatesRouter.post("/", requirePermission("weekly_updates.create"), async (req, res) => {
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    if (!await sourceExists(req.auth!.organizationId, parsed.data.sourceType, parsed.data.sourceId))
      return res.status(404).json({ success: false, error: { code: "SOURCE_NOT_FOUND", message: "Comissão ou projecto não encontrado nesta organização." } });
    if (!req.auth!.roles.some(r => ["DIRECTOR", "VICE_DIRECTOR"].includes(r))) {
      const participant = await OrganizationParticipant.findOne({ where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId }, attributes: ["id"] });
      if (!participant) return res.status(403).json({ success: false, error: { code: "SOURCE_ACCESS_DENIED", message: "Não tem uma associação de membro activa." } });
      const assignment = parsed.data.sourceType === "COMMITTEE"
        ? await CommitteeMember.findOne({ where: { organizationId: req.auth!.organizationId, committeeId: parsed.data.sourceId, participantId: participant.id, status: "ACTIVE" }, attributes: ["id"] })
        : await ProjectMember.findOne({ where: { organizationId: req.auth!.organizationId, projectId: parsed.data.sourceId, participantId: participant.id, status: "ACTIVE" }, attributes: ["id"] });
      if (!assignment) return res.status(403).json({ success: false, error: { code: "SOURCE_ACCESS_DENIED", message: "Só pode criar actualizações para comissões ou projectos em que participa." } });
    }
    const existing = await sequelize.models.WeeklyUpdate.findOne({ where: {
      organizationId: req.auth!.organizationId, sourceType: parsed.data.sourceType, sourceId: parsed.data.sourceId,
      periodStart: parsed.data.periodStart, periodEnd: parsed.data.periodEnd
    } });
    if (existing) return res.status(409).json({ success: false, error: { code: "WEEKLY_UPDATE_EXISTS", message: "Já existe uma actualização para esta entidade e período." } });
    const row = await sequelize.models.WeeklyUpdate.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, ...parsed.data,
      status: "DRAFT", createdBy: req.auth!.userId, isLate: false
    });
    return res.status(201).json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_UPDATE_CREATE_FAILED", message: "Não foi possível criar a actualização." } });
  }
});

weeklyUpdatesRouter.patch("/:id", requirePermission("weekly_updates.create"), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    const row = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, createdBy: req.auth!.userId } });
    if (!row) return res.status(404).json({ success: false, error: { code: "WEEKLY_UPDATE_NOT_FOUND", message: "Actualização não encontrada." } });
    if (!["DRAFT", "RETURNED"].includes(String(row.get("status")))) return res.status(409).json({ success: false, error: { code: "WEEKLY_UPDATE_LOCKED", message: "Só rascunhos ou actualizações devolvidas podem ser editados." } });
    await row.update(parsed.data);
    return res.json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_UPDATE_UPDATE_FAILED", message: "Não foi possível actualizar o registo." } });
  }
});

weeklyUpdatesRouter.post("/:id/submit", requirePermission("weekly_updates.submit"), async (req, res) => {
  try {
    const row = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, createdBy: req.auth!.userId } });
    if (!row) return res.status(404).json({ success: false, error: { code: "WEEKLY_UPDATE_NOT_FOUND", message: "Actualização não encontrada." } });
    if (!["DRAFT", "RETURNED"].includes(String(row.get("status")))) return res.status(409).json({ success: false, error: { code: "INVALID_TRANSITION", message: "Esta actualização não pode ser submetida neste estado." } });
    const snapshot = row.toJSON();
    await row.update({ status: "SUBMITTED", submittedAt: new Date(), submittedBy: req.auth!.userId, reviewedAt: null, reviewedBy: null, reviewComment: null, submittedSnapshot: snapshot });
    return res.json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_UPDATE_SUBMIT_FAILED", message: "Não foi possível submeter a actualização." } });
  }
});

weeklyUpdatesRouter.get("/review-queue", requirePermission("weekly_updates.review"), async (req, res) => {
  if (!req.auth!.roles.includes("DIRECTOR")) return res.status(403).json({ success: false, error: { code: "DIRECTOR_REQUIRED", message: "Apenas o Director pode rever actualizações." } });
  const rows = await sequelize.models.WeeklyUpdate.findAll({ where: { organizationId: req.auth!.organizationId, status: "SUBMITTED" }, order: [["submittedAt", "ASC"]] });
  return res.json({ success: true, data: rows });
});

weeklyUpdatesRouter.post("/:id/review", requirePermission("weekly_updates.review"), async (req, res) => {
  if (!req.auth!.roles.includes("DIRECTOR")) return res.status(403).json({ success: false, error: { code: "DIRECTOR_REQUIRED", message: "Apenas o Director pode aprovar ou devolver." } });
  const parsed = z.object({ decision: z.enum(["APPROVED", "RETURNED"]), comment: z.string().trim().max(3000).optional() }).safeParse(req.body);
  if (!parsed.success || (parsed.data?.decision === "RETURNED" && !parsed.data.comment))
    return res.status(400).json({ success: false, error: { code: "REVIEW_VALIDATION_ERROR", message: "A devolução exige um comentário." } });
  const row = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, status: "SUBMITTED" } });
  if (!row) return res.status(404).json({ success: false, error: { code: "SUBMITTED_UPDATE_NOT_FOUND", message: "Actualização submetida não encontrada." } });
  await row.update({ status: parsed.data.decision, reviewedAt: new Date(), reviewedBy: req.auth!.userId, reviewComment: parsed.data.comment ?? null });
  return res.json({ success: true, data: row });
});


const catalogSchema = z.object({
  committeeTypeCode: z.enum(["EVANGELISM","COMMUNICATION_INFORMATION","FRATERNITY_ECUMENISM","CULTURE","SOCIAL_COMMUNITY","RECREATION_SPORTS","STUDIES_PROJECTS","ADOLESCENTS","OTHER"]),
  code: z.string().trim().min(2).max(80).regex(/^[A-Z0-9_]+$/),
  name: z.string().trim().min(2).max(140),
  description: z.string().max(2000).nullable().optional(),
  activityCategory: z.enum(["WORSHIP","FORMATION","OUTREACH","COMMUNICATION","FRATERNITY","CULTURAL","SPORTS","RECREATION","PROJECT","SOCIAL","ADMINISTRATIVE","OTHER"]),
  sortOrder: z.number().int().min(0).max(10000).optional()
});

function directorOnly(req: import("express").Request, res: import("express").Response): boolean {
  if (req.auth?.roles.includes("DIRECTOR")) return true;
  res.status(403).json({ success: false, error: { code: "DIRECTOR_REQUIRED", message: "Apenas o Director pode gerir o catálogo de actividades." } });
  return false;
}

// Catálogo de sugestões filtrado pelo tipo estatutário da comissão.
weeklyUpdatesRouter.get("/catalog", requirePermission("weekly_updates.create"), async (req, res) => {
  const committeeTypeCode = typeof req.query.committeeTypeCode === "string" ? req.query.committeeTypeCode : undefined;
  const typeSchema = z.enum(["EVANGELISM","COMMUNICATION_INFORMATION","FRATERNITY_ECUMENISM","CULTURE","SOCIAL_COMMUNITY","RECREATION_SPORTS","STUDIES_PROJECTS","ADOLESCENTS","OTHER"]);
  if (committeeTypeCode && !typeSchema.safeParse(committeeTypeCode).success)
    return res.status(400).json({ success: false, error: { code: "INVALID_COMMITTEE_TYPE", message: "Tipo de comissão inválido." } });
  try {
    const where: Record<string, unknown> = { organizationId: req.auth!.organizationId, isActive: true };
    if (committeeTypeCode) where.committeeTypeCode = committeeTypeCode;
    const rows = await sequelize.models.ActivityCatalog.findAll({ where, order: [["committeeTypeCode","ASC"],["sortOrder","ASC"],["name","ASC"]] });
    return res.json({ success: true, data: rows });
  } catch {
    return res.status(500).json({ success: false, error: { code: "ACTIVITY_CATALOG_LIST_FAILED", message: "Não foi possível carregar o catálogo." } });
  }
});

// Criação de actividades locais; as sugestões do sistema nunca são sobrescritas.
weeklyUpdatesRouter.post("/catalog", requirePermission("weekly_updates.create"), async (req, res) => {
  if (!directorOnly(req, res)) return;
  const parsed = catalogSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados do catálogo inválidos.", details: parsed.error.flatten() } });
  try {
    const duplicate = await sequelize.models.ActivityCatalog.findOne({ where: {
      organizationId: req.auth!.organizationId, committeeTypeCode: parsed.data.committeeTypeCode, code: parsed.data.code
    } });
    if (duplicate) return res.status(409).json({ success: false, error: { code: "CATALOG_ITEM_EXISTS", message: "Já existe uma actividade com este código para esta comissão." } });
    const row = await sequelize.models.ActivityCatalog.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, ...parsed.data,
      description: parsed.data.description ?? null, formSchema: {}, isSystem: false,
      isActive: true, sortOrder: parsed.data.sortOrder ?? 100, createdBy: req.auth!.userId
    });
    return res.status(201).json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "ACTIVITY_CATALOG_CREATE_FAILED", message: "Não foi possível criar a actividade no catálogo." } });
  }
});

// Activar/desactivar uma sugestão sem apagar o histórico das actividades já registadas.
weeklyUpdatesRouter.patch("/catalog/:id", requirePermission("weekly_updates.create"), async (req, res) => {
  if (!directorOnly(req, res)) return;
  const parsed = z.object({ isActive: z.boolean() }).strict().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Indique se a actividade deve ficar activa." } });
  try {
    const row = await sequelize.models.ActivityCatalog.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!row) return res.status(404).json({ success: false, error: { code: "CATALOG_ITEM_NOT_FOUND", message: "Actividade do catálogo não encontrada." } });
    await row.update({ isActive: parsed.data.isActive });
    return res.json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "ACTIVITY_CATALOG_UPDATE_FAILED", message: "Não foi possível actualizar a actividade." } });
  }
});
