import { Router } from "express";
import { Op, QueryTypes } from "sequelize";
import { z } from "zod";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { Committee, Project } from "../models";
import { sequelize } from "../config/database";

export const reportsRouter = Router();
reportsRouter.use(authenticate);

const filterSchema = z.object({
  start: z.string().date(),
  end: z.string().date()
}).refine(value => value.end >= value.start, { path: ["end"], message: "A data final deve ser igual ou posterior à inicial." });


reportsRouter.get("/export.csv", requirePermission("reports.export"), requireRole("SECRETARY", "TREASURER"), async (req, res) => {
  const parsed = filterSchema.safeParse({ start: req.query.start, end: req.query.end });
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "INVALID_REPORT_PERIOD", message: "Indique um período válido (start e end)." } });
  try {
    const { start, end } = parsed.data;
    const organizationId = req.auth!.organizationId;
    const updates = await sequelize.models.WeeklyUpdate.findAll({
      where: { organizationId, status: "APPROVED", periodStart: { [Op.lte]: end }, periodEnd: { [Op.gte]: start } },
      order: [["periodStart", "ASC"]]
    });
    const updateRows = updates.map(row => row.toJSON() as any);
    const ids = updateRows.map(row => row.id);
    const activities = ids.length
      ? await sequelize.models.WeeklyActivity.findAll({ where: { organizationId, weeklyUpdateId: { [Op.in]: ids } }, order: [["plannedDate", "ASC"]] })
      : [];
    const committeeIds = [...new Set(updateRows.filter(row => row.sourceType === "COMMITTEE").map(row => row.sourceId))];
    const projectIds = [...new Set(updateRows.filter(row => row.sourceType === "PROJECT").map(row => row.sourceId))];
    const committees = committeeIds.length ? await Committee.findAll({ where: { organizationId, id: { [Op.in]: committeeIds } }, attributes: ["id", "name"] }) : [];
    const projects = projectIds.length ? await Project.findAll({ where: { organizationId, id: { [Op.in]: projectIds } }, attributes: ["id", "name"] }) : [];
    const names = new Map<string, string>();
    committees.forEach(row => names.set(String(row.id), String(row.get("name"))));
    projects.forEach(row => names.set(String(row.id), String(row.get("name"))));
    const updateMap = new Map(updateRows.map(row => [row.id, row]));
    const escape = (value: unknown) => {
      const raw = String(value ?? "");
      const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(raw) ? "'" + raw : raw;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const lines = [
      ["Entidade", "Tipo", "Período inicial", "Período final", "Actividade", "Categoria", "Estado", "Data planeada", "Data realizada", "Tema", "Pregador/Ensinador", "Resultados", "Dificuldades"].map(escape).join(";")
    ];
    for (const activityModel of activities) {
      const activity = activityModel.toJSON() as any;
      const parent = updateMap.get(activity.weeklyUpdateId);
      if (!parent) continue;
      lines.push([
        names.get(parent.sourceId) ?? "Entidade", parent.sourceType === "COMMITTEE" ? "Comissão" : "Projecto",
        parent.periodStart, parent.periodEnd, activity.title, activity.activityCategory, activity.status,
        activity.plannedDate, activity.actualDate, activity.theme, activity.speaker, activity.outcomes, activity.difficulties
      ].map(escape).join(";"));
    }
    const csv = "\uFEFF" + lines.join("\r\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="gestjuve-relatorio-${start}-${end}.csv"`);
    return res.send(csv);
  } catch {
    return res.status(500).json({ success: false, error: { code: "REPORT_EXPORT_FAILED", message: "Não foi possível exportar o relatório." } });
  }
});

reportsRouter.get("/", requirePermission("reports.read"), requireRole("ADMIN", "DIRECTOR", "VICE_DIRECTOR", "SECRETARY", "COMMITTEE_COORDINATOR", "COMMITTEE_SECRETARY", "PROJECT_COORDINATOR"), async (req, res) => {
  const parsed = filterSchema.safeParse({ start: req.query.start, end: req.query.end });
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "INVALID_REPORT_PERIOD", message: "Indique um período válido (start e end)." } });
  try {
    const { start, end } = parsed.data;
    const organizationId = req.auth!.organizationId;
    const updates = await sequelize.models.WeeklyUpdate.findAll({
      where: { organizationId, status: "APPROVED", periodStart: { [Op.lte]: end }, periodEnd: { [Op.gte]: start } },
      order: [["periodStart", "ASC"]]
    });
    const updateRows = updates.map(row => row.toJSON() as any);
    const ids = updateRows.map(row => row.id);
    const activities = ids.length
      ? await sequelize.models.WeeklyActivity.findAll({ where: { organizationId, weeklyUpdateId: { [Op.in]: ids } }, order: [["plannedDate", "ASC"]] })
      : [];
    const activityRows = activities.map(row => row.toJSON() as any);
    const committees = await Committee.findAll({ where: { organizationId }, attributes: ["id", "name"] });
    const projects = await Project.findAll({ where: { organizationId }, attributes: ["id", "name"] });
    const names = new Map<string, string>();
    committees.forEach(row => names.set(String(row.id), String(row.get("name"))));
    projects.forEach(row => names.set(String(row.id), String(row.get("name"))));
    const grouped = new Map<string, any>();
    for (const update of updateRows) {
      const key = update.sourceType + ":" + update.sourceId;
      const item = grouped.get(key) ?? { sourceType: update.sourceType, sourceId: update.sourceId, name: names.get(update.sourceId) ?? "Entidade", updates: 0, activities: 0, planned: 0, completed: 0, postponed: 0, cancelled: 0, participated: 0 };
      item.updates++;
      grouped.set(key, item);
    }
    const updateMap = new Map(updateRows.map(row => [row.id, row]));
    const totals = { updates: updateRows.length, activities: activityRows.length, planned: 0, completed: 0, postponed: 0, cancelled: 0, participated: 0, worships: 0 };
    for (const activity of activityRows) {
      const parent = updateMap.get(activity.weeklyUpdateId);
      if (!parent) continue;
      const item = grouped.get(parent.sourceType + ":" + parent.sourceId);
      if (item) {
        item.activities++;
        if (["PLANNED", "COMPLETED", "POSTPONED", "CANCELLED", "PARTICIPATED"].includes(activity.status)) item[activity.status.toLowerCase()]++;
      }
      if (["PLANNED", "COMPLETED", "POSTPONED", "CANCELLED", "PARTICIPATED"].includes(activity.status)) totals[activity.status.toLowerCase() as keyof typeof totals]++;
      if (activity.activityCategory === "WORSHIP") totals.worships++;
    }
    const executionRate = (totals.completed + totals.participated + totals.cancelled + totals.postponed + totals.planned) > 0
      ? Math.round((totals.completed / (totals.completed + totals.planned + totals.postponed + totals.cancelled)) * 100)
      : 0;
    const profileRows = await sequelize.query<{ theme: string | null; scripture_reference: string | null; vision: string | null; general_objective: string | null; estimated_youth_count: number | null }>(
      "SELECT theme, scripture_reference, vision, general_objective, estimated_youth_count FROM organization_report_profiles WHERE organization_id = :organizationId",
      { replacements: { organizationId }, type: QueryTypes.SELECT }
    );
    const institutionalProfile = profileRows[0];
    const profileComplete = Boolean(institutionalProfile?.theme && institutionalProfile?.scripture_reference && institutionalProfile?.vision && institutionalProfile?.general_objective && institutionalProfile?.estimated_youth_count !== null && institutionalProfile?.estimated_youth_count !== undefined);
    const coverage = [
      { code: "ACTIVITIES", label: "Actividades aprovadas", status: "AVAILABLE", detail: "Consolidadas a partir das actualizações semanais aprovadas." },
      { code: "ORGANIZATION_PROFILE", label: "Perfil da organização, visão e objectivos", status: profileComplete ? "AVAILABLE" : "MISSING", detail: profileComplete ? "Perfil institucional registado. Confirme a caracterização geográfica, social, objectivos específicos e metas antes da emissão." : "Preencha tema, texto bíblico, visão, objectivo geral e número de jovens no módulo Perfil institucional." },
      { code: "FUNCTIONAL_ASSESSMENT", label: "Estado geral e funcional da organização", status: "MISSING", detail: "Falta a avaliação estruturada das áreas espiritual, fraternal, recreativa, comunitária, financeira e das relações institucionais." },
      { code: "ROUTINE_SCHEDULE", label: "Dinâmica e calendário regular de trabalho", status: "MISSING", detail: "Falta o registo dos dias, locais, horários e modalidades das actividades regulares." },
      { code: "EVANGELISM", label: "Pessoas evangelizadas e membros reavivados", status: "MISSING", detail: "Faltam indicadores próprios de evangelização e acompanhamento." },
      { code: "PARTICIPATION_VISITS", label: "Participações e visitas recebidas", status: "MISSING", detail: "As participações externas registadas não substituem o registo de visitas recebidas." },
      { code: "ANNEXES", label: "Anexos A, B e C", status: "MISSING", detail: "Faltam os instrumentos de avaliação das classes distantes, plano curricular e implementação do PDO." },
      { code: "THEME_SCRIPTURE", label: "Tema institucional e texto bíblico", status: "MISSING", detail: "Falta a configuração institucional validada para o período." }
    ];
    return res.json({ success: true, data: { period: { start, end }, totals, executionRate, bySource: Array.from(grouped.values()).sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name)), coverage, finalIssueAllowed: coverage.every(item => item.status === "AVAILABLE" || item.status === "NO_RECORDS"), generatedAt: new Date().toISOString() } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "REPORT_GENERATION_FAILED", message: "Não foi possível gerar o relatório." } });
  }
});
