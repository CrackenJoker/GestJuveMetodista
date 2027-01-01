import { Router } from "express";
import { randomUUID } from "node:crypto";
import { Op } from "sequelize";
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

function isMonitoringRole(roles: string[]): boolean {
  return roles.some(role => ["ADMIN", "DIRECTOR", "VICE_DIRECTOR"].includes(role));
}

async function isResponsibleForSource(req: import("express").Request, type: "COMMITTEE" | "PROJECT", id: string): Promise<boolean> {
  if (isMonitoringRole(req.auth!.roles)) return false;
  const participant = await OrganizationParticipant.findOne({
    where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, status: "ACTIVE" },
    attributes: ["id"]
  });
  if (!participant) return false;
  if (type === "COMMITTEE") {
    return Boolean(await CommitteeMember.findOne({
      where: { organizationId: req.auth!.organizationId, committeeId: id, participantId: participant.id, status: "ACTIVE", isLeader: true },
      attributes: ["id"]
    }));
  }
  return Boolean(await ProjectMember.findOne({
    where: { organizationId: req.auth!.organizationId, projectId: id, participantId: participant.id, status: "ACTIVE", assignmentRole: "COORDINATOR" },
    attributes: ["id"]
  }));
}

weeklyUpdatesRouter.get("/dashboard", requirePermission("reports.read"), async (req, res) => {
  if (!isMonitoringRole(req.auth!.roles)) return res.status(403).json({ success: false, error: { code: "MONITORING_ROLE_REQUIRED", message: "Apenas a Administração e a Direcção podem consultar o painel global." } });
  try {
    const organizationId = req.auth!.organizationId;
    const updates = await sequelize.models.WeeklyUpdate.findAll({ where: { organizationId }, order: [["periodStart", "ASC"]] });
    const activities = await sequelize.models.WeeklyActivity.findAll({ where: { organizationId } });
    const committees = await Committee.findAll({ where: { organizationId }, attributes: ["id", "name"] });
    const projects = await Project.findAll({ where: { organizationId }, attributes: ["id", "name"] });
    const updateRows = updates.map(row => row.toJSON() as any);
    const activityRows = activities.map(row => row.toJSON() as any);
    const count = (rows: any[], status: string) => rows.filter(row => row.status === status).length;
    const sourceNames = new Map<string, string>();
    committees.forEach(row => sourceNames.set(String(row.id), String(row.get("name"))));
    projects.forEach(row => sourceNames.set(String(row.id), String(row.get("name"))));
    const bySource = new Map<string, { sourceType: string; sourceId: string; name: string; updates: number; activities: number; completed: number; planned: number }>();
    for (const row of updateRows) {
      const key = row.sourceType + ":" + row.sourceId;
      const item = bySource.get(key) ?? { sourceType: row.sourceType, sourceId: row.sourceId, name: sourceNames.get(row.sourceId) ?? "Entidade", updates: 0, activities: 0, completed: 0, planned: 0 };
      item.updates += 1; bySource.set(key, item);
    }
    const updateMap = new Map(updateRows.map(row => [row.id, row]));
    for (const row of activityRows) {
      const parent = updateMap.get(row.weeklyUpdateId);
      if (!parent) continue;
      const key = parent.sourceType + ":" + parent.sourceId;
      const item = bySource.get(key) ?? { sourceType: parent.sourceType, sourceId: parent.sourceId, name: sourceNames.get(parent.sourceId) ?? "Entidade", updates: 0, activities: 0, completed: 0, planned: 0 };
      item.activities += 1;
      if (row.status === "COMPLETED") item.completed += 1;
      if (row.status === "PLANNED") item.planned += 1;
      bySource.set(key, item);
    }
    const monthly = new Map<string, { month: string; planned: number; completed: number }>();
    for (const row of activityRows) {
      const date = row.actualDate || row.plannedDate;
      if (!date) continue;
      const month = String(date).slice(0, 7);
      const item = monthly.get(month) ?? { month, planned: 0, completed: 0 };
      if (row.status === "PLANNED") item.planned += 1;
      if (row.status === "COMPLETED") item.completed += 1;
      monthly.set(month, item);
    }
    return res.json({ success: true, data: {
      totals: { committees: committees.length, projects: projects.length, updates: updateRows.length, submitted: count(updateRows, "SUBMITTED"), approved: count(updateRows, "APPROVED"), returned: count(updateRows, "RETURNED"), drafts: count(updateRows, "DRAFT"), activities: activityRows.length, planned: count(activityRows, "PLANNED"), completed: count(activityRows, "COMPLETED"), postponed: count(activityRows, "POSTPONED"), cancelled: count(activityRows, "CANCELLED"), participated: count(activityRows, "PARTICIPATED"), lateUpdates: updateRows.filter(row => row.isLate).length },
      bySource: Array.from(bySource.values()).sort((a, b) => b.activities - a.activities),
      monthly: Array.from(monthly.values()).sort((a, b) => a.month.localeCompare(b.month)),
      generatedAt: new Date().toISOString()
    } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "DASHBOARD_LOAD_FAILED", message: "Não foi possível carregar os indicadores da organização." } });
  }
});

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
    if (!await isResponsibleForSource(req, parsed.data.sourceType, parsed.data.sourceId))
      return res.status(403).json({ success: false, error: { code: "SOURCE_ACCESS_DENIED", message: "Só o responsável formal da comissão ou coordenador do projecto pode lançar actividades. A Direcção tem acesso apenas de monitorização." } });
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
    if (!await isResponsibleForSource(req, String(row.get("sourceType")) as "COMMITTEE" | "PROJECT", String(row.get("sourceId"))))
      return res.status(403).json({ success: false, error: { code: "SOURCE_ACCESS_DENIED", message: "Apenas o responsável actual pode submeter esta actualização." } });
    if (!["DRAFT", "RETURNED"].includes(String(row.get("status")))) return res.status(409).json({ success: false, error: { code: "WEEKLY_UPDATE_LOCKED", message: "Só rascunhos ou actualizações devolvidas podem ser editados." } });
    await row.update(parsed.data);
    return res.json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_UPDATE_UPDATE_FAILED", message: "Não foi possível actualizar o registo." } });
  }
});

weeklyUpdatesRouter.post("/:id/submit", requirePermission("weekly_updates.create"), async (req, res) => {
  try {
    const row = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, createdBy: req.auth!.userId } });
    if (!row) return res.status(404).json({ success: false, error: { code: "WEEKLY_UPDATE_NOT_FOUND", message: "Actualização não encontrada." } });
    if (!await isResponsibleForSource(req, String(row.get("sourceType")) as "COMMITTEE" | "PROJECT", String(row.get("sourceId"))))
      return res.status(403).json({ success: false, error: { code: "SOURCE_ACCESS_DENIED", message: "Apenas o responsável actual pode editar esta actualização." } });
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


const activityFields = z.object({
  catalogActivityId: z.string().uuid().nullable().optional(),
  activityTypeCode: z.string().trim().min(2).max(80).default("OTHER"),
  activityTypeName: z.string().trim().min(2).max(140).default("Actividade extraordinária"),
  activityCategory: z.enum(["WORSHIP","FORMATION","OUTREACH","COMMUNICATION","FRATERNITY","CULTURAL","SPORTS","RECREATION","PROJECT","SOCIAL","ADMINISTRATIVE","OTHER"]).default("OTHER"),
  title: z.string().trim().min(3).max(180),
  description: z.string().max(5000).nullable().optional(),
  objective: z.string().max(3000).nullable().optional(),
  plannedDate: z.string().date().nullable().optional(),
  actualDate: z.string().date().nullable().optional(),
  location: z.string().max(180).nullable().optional(),
  status: z.enum(["PLANNED","COMPLETED","POSTPONED","CANCELLED","PARTICIPATED"]).default("PLANNED"),
  responsibleParticipantId: z.string().uuid().nullable().optional(),
  theme: z.string().max(180).nullable().optional(),
  speaker: z.string().max(180).nullable().optional(),
  presenters: z.array(z.string().trim().min(1).max(120)).max(20).nullable().optional(),
  outcomes: z.string().max(5000).nullable().optional(),
  difficulties: z.string().max(5000).nullable().optional(),
  nextSteps: z.string().max(5000).nullable().optional(),
  statusReason: z.string().max(3000).nullable().optional(),
  externalOrganizer: z.string().max(180).nullable().optional()
});

const activitySchema = activityFields.superRefine((value, ctx) => {
  if (value.status === "PLANNED" && !value.plannedDate)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["plannedDate"], message: "Indique a data prevista." });
  if (value.status === "COMPLETED" && !value.actualDate)
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["actualDate"], message: "Indique a data de realização." });
  if (["POSTPONED","CANCELLED"].includes(value.status) && !value.statusReason?.trim())
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["statusReason"], message: "Justifique o adiamento ou cancelamento." });
  if (value.status === "PARTICIPATED" && !value.externalOrganizer?.trim())
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["externalOrganizer"], message: "Indique a entidade organizadora." });
  if (value.activityTypeCode === "OTHER" && !value.statusReason?.trim())
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["statusReason"], message: "Justifique a actividade extraordinária." });
});

async function canEditWeeklyUpdate(update: any, req: import("express").Request): Promise<boolean> {
  if (isMonitoringRole(req.auth!.roles)) return false;
  if (!["DRAFT","RETURNED"].includes(String(update.get("status")))) return false;
  if (update.get("createdBy") !== req.auth!.userId) return false;
  return isResponsibleForSource(req, String(update.get("sourceType")) as "COMMITTEE" | "PROJECT", String(update.get("sourceId")));
}

weeklyUpdatesRouter.get("/:id/activities", requirePermission("weekly_updates.create"), async (req, res) => {
  try {
    const update = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!update) return res.status(404).json({ success: false, error: { code: "WEEKLY_UPDATE_NOT_FOUND", message: "Actualização semanal não encontrada." } });
    const monitoring = isMonitoringRole(req.auth!.roles);
    const participant = await OrganizationParticipant.findOne({
      where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, status: "ACTIVE" },
      attributes: ["id"]
    });
    let assignedToSource = false;
    if (participant && update.get("sourceType") === "COMMITTEE") {
      assignedToSource = Boolean(await CommitteeMember.findOne({
        where: {
          organizationId: req.auth!.organizationId,
          committeeId: update.get("sourceId"),
          participantId: participant.id,
          status: "ACTIVE",
          [Op.or]: [
            ...(req.auth!.roles.includes("COMMITTEE_COORDINATOR") ? [{ isLeader: true }] : []),
            ...(req.auth!.roles.includes("COMMITTEE_SECRETARY") ? [{ functionTitle: { [Op.iLike]: "%secret%" } }] : [])
          ]
        },
        attributes: ["id"]
      }));
    } else if (participant && update.get("sourceType") === "PROJECT") {
      assignedToSource = Boolean(await ProjectMember.findOne({
        where: { organizationId: req.auth!.organizationId, projectId: update.get("sourceId"), participantId: participant.id, status: "ACTIVE" },
        attributes: ["id"]
      }));
    }
    if (!monitoring && !assignedToSource && update.get("createdBy") !== req.auth!.userId) {
      return res.status(403).json({ success: false, error: { code: "WEEKLY_UPDATE_ACCESS_DENIED", message: "Não tem acesso às actividades desta actualização." } });
    }
    const rows = await sequelize.models.WeeklyActivity.findAll({ where: { weeklyUpdateId: update.get("id"), organizationId: req.auth!.organizationId }, order: [["plannedDate","ASC"],["createdAt","ASC"]] });
    return res.json({ success: true, data: rows });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_ACTIVITIES_LIST_FAILED", message: "Não foi possível carregar as actividades." } });
  }
});

weeklyUpdatesRouter.post("/:id/activities", requirePermission("weekly_updates.create"), async (req, res) => {
  const parsed = activitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados da actividade inválidos.", details: parsed.error.flatten() } });
  try {
    const update = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!update) return res.status(404).json({ success: false, error: { code: "WEEKLY_UPDATE_NOT_FOUND", message: "Actualização semanal não encontrada." } });
    if (!await canEditWeeklyUpdate(update, req)) return res.status(409).json({ success: false, error: { code: "WEEKLY_UPDATE_LOCKED", message: "Só é possível adicionar actividades a rascunhos ou actualizações devolvidas." } });
    let activityTypeCode = parsed.data.activityTypeCode;
    let activityTypeName = parsed.data.activityTypeName;
    let activityCategory = parsed.data.activityCategory;
    if (parsed.data.catalogActivityId) {
      const catalogItem = await sequelize.models.ActivityCatalog.findOne({ where: {
        id: parsed.data.catalogActivityId, organizationId: req.auth!.organizationId, isActive: true
      } });
      if (!catalogItem) return res.status(404).json({ success: false, error: { code: "CATALOG_ITEM_NOT_FOUND", message: "A sugestão seleccionada não existe ou está desactivada." } });
      activityTypeCode = String(catalogItem.get("code"));
      activityTypeName = String(catalogItem.get("name"));
      activityCategory = String(catalogItem.get("activityCategory")) as typeof activityCategory;
      if (update.get("sourceType") === "COMMITTEE") {
        const committee = await Committee.findOne({ where: { id: update.get("sourceId"), organizationId: req.auth!.organizationId } });
        const committeeType = committee?.get("committeeTypeCode");
        if (committeeType && committeeType !== catalogItem.get("committeeTypeCode"))
          return res.status(400).json({ success: false, error: { code: "CATALOG_COMMITTEE_TYPE_MISMATCH", message: "Esta actividade não pertence ao tipo desta comissão." } });
      }
    }
    if (parsed.data.responsibleParticipantId) {
      const participant = await OrganizationParticipant.findOne({ where: { id: parsed.data.responsibleParticipantId, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
      if (!participant) return res.status(400).json({ success: false, error: { code: "INVALID_RESPONSIBLE", message: "O responsável seleccionado não pertence à organização ou está inactivo." } });
    }
    const row = await sequelize.models.WeeklyActivity.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, weeklyUpdateId: update.get("id"),
      ...parsed.data, activityTypeCode, activityTypeName, activityCategory,
      description: parsed.data.description ?? null, objective: parsed.data.objective ?? null,
      plannedDate: parsed.data.plannedDate ?? null, actualDate: parsed.data.actualDate ?? null,
      location: parsed.data.location ?? null, responsibleParticipantId: parsed.data.responsibleParticipantId ?? null,
      theme: parsed.data.theme ?? null, speaker: parsed.data.speaker ?? null, presenters: parsed.data.presenters ?? null,
      outcomes: parsed.data.outcomes ?? null, difficulties: parsed.data.difficulties ?? null,
      nextSteps: parsed.data.nextSteps ?? null, statusReason: parsed.data.statusReason ?? null,
      externalOrganizer: parsed.data.externalOrganizer ?? null, extraData: {}, createdBy: req.auth!.userId
    });
    return res.status(201).json({ success: true, data: row });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_ACTIVITY_CREATE_FAILED", message: "Não foi possível registar a actividade." } });
  }
});

weeklyUpdatesRouter.patch("/:id/activities/:activityId", requirePermission("weekly_updates.create"), async (req, res) => {
  const parsed = activityFields.partial().safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0)
    return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Indique dados válidos para actualizar." } });
  try {
    const update = await sequelize.models.WeeklyUpdate.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!update) return res.status(404).json({ success: false, error: { code: "WEEKLY_UPDATE_NOT_FOUND", message: "Actualização semanal não encontrada." } });
    if (!await canEditWeeklyUpdate(update, req)) return res.status(409).json({ success: false, error: { code: "WEEKLY_UPDATE_LOCKED", message: "Esta actualização já não pode ser editada." } });
    const activity = await sequelize.models.WeeklyActivity.findOne({ where: { id: req.params.activityId, weeklyUpdateId: update.get("id"), organizationId: req.auth!.organizationId } });
    if (!activity) return res.status(404).json({ success: false, error: { code: "WEEKLY_ACTIVITY_NOT_FOUND", message: "Actividade não encontrada." } });
    const merged = { ...activity.toJSON(), ...parsed.data };
    const validation = activitySchema.safeParse({
      ...merged,
      catalogActivityId: merged.catalogActivityId ?? null,
      plannedDate: merged.plannedDate ?? null, actualDate: merged.actualDate ?? null,
      responsibleParticipantId: merged.responsibleParticipantId ?? null,
      presenters: merged.presenters ?? null, statusReason: merged.statusReason ?? null,
      externalOrganizer: merged.externalOrganizer ?? null
    });
    if (!validation.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "A actividade não cumpre as regras do estado seleccionado.", details: validation.error.flatten() } });
    await activity.update(parsed.data);
    return res.json({ success: true, data: activity });
  } catch {
    return res.status(500).json({ success: false, error: { code: "WEEKLY_ACTIVITY_UPDATE_FAILED", message: "Não foi possível actualizar a actividade." } });
  }
});
