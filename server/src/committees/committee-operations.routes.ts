import { Router } from "express";
import { randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";
import { z } from "zod";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { sequelize } from "../config/database";

export const committeeOperationsRouter = Router();
committeeOperationsRouter.use(authenticate);

const recordSchema = z.object({
  recordType: z.enum(["ACTIVITY", "METRIC", "PUBLICATION", "TASK", "PARTNER"]),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(4000).nullable().optional(),
  eventDate: z.string().date().nullable().optional(),
  location: z.string().trim().max(180).nullable().optional(),
  status: z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "POSTPONED", "CANCELLED", "PUBLISHED", "PENDING"]).default("PLANNED"),
  metricKey: z.string().trim().max(60).nullable().optional(),
  metricValue: z.number().min(0).max(100000000).nullable().optional(),
  channel: z.string().trim().max(40).nullable().optional(),
  externalUrl: z.string().url().max(1000).nullable().optional()
}).superRefine((value, ctx) => {
  if (value.recordType === "METRIC" && (!value.metricKey || value.metricValue === null || value.metricValue === undefined)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["metricKey"], message: "Uma métrica exige indicador e valor." });
  }
});

async function access(req: import("express").Request, committeeId: string, write = false): Promise<boolean> {
  const roles = req.auth!.roles;
  if (!write && roles.some(role => ["ADMIN", "DIRECTOR", "VICE_DIRECTOR"].includes(role))) return true;
  if (write && roles.some(role => ["ADMIN", "DIRECTOR", "VICE_DIRECTOR"].includes(role))) return false;
  if (!roles.some(role => ["COMMITTEE_COORDINATOR", "COMMITTEE_SECRETARY"].includes(role))) return false;
  const rows = await sequelize.query<{ allowed: number }>(
    `SELECT 1 AS allowed
       FROM organization_participants op
       JOIN committee_members cm ON cm.participant_id = op.id AND cm.organization_id = op.organization_id
       JOIN committees c ON c.id = cm.committee_id AND c.organization_id = cm.organization_id
      WHERE op.organization_id = :organizationId AND op.membership_id = :membershipId
        AND op.status = 'ACTIVE' AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE'
        AND cm.committee_id = :committeeId
        AND ((:isCoordinator = TRUE AND cm.is_leader = TRUE)
          OR (:isSecretary = TRUE AND cm.function_title ILIKE '%secret%'))
      LIMIT 1`,
    { replacements: {
      organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, committeeId,
      isCoordinator: roles.includes("COMMITTEE_COORDINATOR"), isSecretary: roles.includes("COMMITTEE_SECRETARY")
    }, type: QueryTypes.SELECT }
  );
  return rows.length > 0;
}

committeeOperationsRouter.get("/:id/operations", requirePermission("committees.read"), async (req, res) => {
  try {
    if (!await access(req, req.params.id)) return res.status(403).json({ success: false, error: { code: "COMMITTEE_ACCESS_DENIED", message: "Não tem acesso a esta comissão." } });
    const committees = await sequelize.query<{ committeeTypeCode: string }>(
      "SELECT committee_type_code AS \"committeeTypeCode\" FROM committees WHERE id = :id AND organization_id = :organizationId AND status = 'ACTIVE'",
      { replacements: { id: req.params.id, organizationId: req.auth!.organizationId }, type: QueryTypes.SELECT }
    );
    if (!committees.length) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão não encontrada." } });
    const organizationAgenda = committees[0].committeeTypeCode === "COMMUNICATION_INFORMATION";
    const records = await sequelize.query(
      `SELECT * FROM (
         SELECT r.id, r.committee_id AS "committeeId", c.name AS "committeeName",
                r.record_type AS "recordType", r.title, r.description,
                r.event_date AS "eventDate", r.location, r.status,
                r.metric_key AS "metricKey", r.metric_value AS "metricValue",
                r.channel, r.external_url AS "externalUrl", r.created_at AS "createdAt"
           FROM committee_operational_records r
           JOIN committees c ON c.id = r.committee_id AND c.organization_id = r.organization_id
          WHERE r.organization_id = :organizationId
            AND (:organizationAgenda = TRUE OR r.committee_id = :committeeId)
            AND (:organizationAgenda = FALSE OR r.record_type = 'ACTIVITY')
         UNION ALL
         SELECT wa.id, wu.source_id AS "committeeId", c.name AS "committeeName",
                'ACTIVITY'::varchar AS "recordType", wa.title,
                COALESCE(wa.outcomes, wa.description) AS description,
                COALESCE(wa.actual_date, wa.planned_date) AS "eventDate",
                wa.location, wa.status, NULL::varchar AS "metricKey",
                NULL::numeric AS "metricValue", NULL::varchar AS channel,
                NULL::text AS "externalUrl", wa.created_at AS "createdAt"
           FROM weekly_activities wa
           JOIN weekly_updates wu ON wu.id = wa.weekly_update_id AND wu.organization_id = wa.organization_id
           JOIN committees c ON c.id = wu.source_id AND c.organization_id = wu.organization_id
          WHERE wa.organization_id = :organizationId AND wu.source_type = 'COMMITTEE'
            AND wu.status IN ('SUBMITTED','APPROVED')
            AND (:organizationAgenda = TRUE OR wu.source_id = :committeeId)
       ) agenda
       ORDER BY "eventDate" ASC NULLS LAST, "createdAt" DESC
       LIMIT 150`,
      { replacements: { organizationId: req.auth!.organizationId, committeeId: req.params.id, organizationAgenda }, type: QueryTypes.SELECT }
    );
    const summary = await sequelize.query(
      `SELECT
         COUNT(*) FILTER (WHERE record_type = 'ACTIVITY')::int AS activities,
         COUNT(*) FILTER (WHERE record_type = 'ACTIVITY' AND status = 'COMPLETED')::int AS completed,
         COUNT(*) FILTER (WHERE record_type = 'ACTIVITY' AND status = 'PLANNED')::int AS planned,
         COUNT(*) FILTER (WHERE record_type = 'PUBLICATION' AND status = 'PUBLISHED')::int AS publications,
         COUNT(*) FILTER (WHERE record_type = 'TASK' AND status IN ('PLANNED','IN_PROGRESS','PENDING'))::int AS openTasks
       FROM committee_operational_records
       WHERE organization_id = :organizationId AND (committee_id = :committeeId OR (:organizationAgenda = TRUE AND record_type = 'ACTIVITY'))`,
      { replacements: { organizationId: req.auth!.organizationId, committeeId: req.params.id, organizationAgenda }, type: QueryTypes.SELECT }
    );
    const metrics = await sequelize.query(
      `SELECT metric_key AS "metricKey", SUM(metric_value)::float AS value
         FROM committee_operational_records
        WHERE organization_id = :organizationId AND committee_id = :committeeId AND record_type = 'METRIC'
        GROUP BY metric_key ORDER BY metric_key`,
      { replacements: { organizationId: req.auth!.organizationId, committeeId: req.params.id }, type: QueryTypes.SELECT }
    );
    return res.json({ success: true, data: { records, summary: summary[0] ?? {}, metrics, organizationAgenda } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_OPERATIONS_FAILED", message: "Não foi possível carregar o espaço operacional." } });
  }
});

committeeOperationsRouter.post("/:id/operations", requirePermission("committees.read"), async (req, res) => {
  const parsed = recordSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados operacionais inválidos.", details: parsed.error.flatten() } });
  try {
    if (!await access(req, req.params.id, true)) return res.status(403).json({ success: false, error: { code: "COMMITTEE_WRITE_DENIED", message: "Só o coordenador ou secretário autorizado pode lançar registos nesta comissão." } });
    const committee = await sequelize.query<{ id: string }>(
      "SELECT id FROM committees WHERE id = :id AND organization_id = :organizationId AND status = 'ACTIVE'",
      { replacements: { id: req.params.id, organizationId: req.auth!.organizationId }, type: QueryTypes.SELECT }
    );
    if (!committee.length) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão activa não encontrada." } });
    const value = parsed.data;
    const rows = await sequelize.query(
      `INSERT INTO committee_operational_records
        (id, organization_id, committee_id, record_type, title, description, event_date, location, status,
         metric_key, metric_value, channel, external_url, created_by, updated_by)
       VALUES
        (:id, :organizationId, :committeeId, :recordType, :title, :description, :eventDate, :location, :status,
         :metricKey, :metricValue, :channel, :externalUrl, :userId, :userId)
       RETURNING id, committee_id AS "committeeId", record_type AS "recordType", title, description,
         event_date AS "eventDate", location, status, metric_key AS "metricKey",
         metric_value AS "metricValue", channel, external_url AS "externalUrl", created_at AS "createdAt"`,
      { replacements: {
        id: randomUUID(), organizationId: req.auth!.organizationId, committeeId: req.params.id,
        recordType: value.recordType, title: value.title, description: value.description ?? null,
        eventDate: value.eventDate ?? null, location: value.location ?? null, status: value.status,
        metricKey: value.metricKey ?? null, metricValue: value.metricValue ?? null,
        channel: value.channel ?? null, externalUrl: value.externalUrl ?? null, userId: req.auth!.userId
      }, type: QueryTypes.SELECT }
    );
    return res.status(201).json({ success: true, data: rows[0] });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_OPERATION_CREATE_FAILED", message: "Não foi possível guardar o registo operacional." } });
  }
});

const statusSchema = z.object({
  status: z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "POSTPONED", "CANCELLED", "PUBLISHED", "PENDING"])
});

committeeOperationsRouter.patch("/:id/operations/:recordId", requirePermission("committees.read"), async (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Estado operacional inválido." } });
  try {
    if (!await access(req, req.params.id, true)) return res.status(403).json({ success: false, error: { code: "COMMITTEE_WRITE_DENIED", message: "Não tem autorização para actualizar esta comissão." } });
    const rows = await sequelize.query(
      `UPDATE committee_operational_records
          SET status = :status, updated_by = :userId, updated_at = NOW()
        WHERE id = :recordId AND committee_id = :committeeId AND organization_id = :organizationId
        RETURNING id, status`,
      { replacements: { status: parsed.data.status, userId: req.auth!.userId, recordId: req.params.recordId, committeeId: req.params.id, organizationId: req.auth!.organizationId }, type: QueryTypes.SELECT }
    );
    if (!rows.length) return res.status(404).json({ success: false, error: { code: "OPERATION_NOT_FOUND", message: "Registo operacional não encontrado nesta comissão." } });
    return res.json({ success: true, data: rows[0] });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_OPERATION_UPDATE_FAILED", message: "Não foi possível actualizar o estado do registo." } });
  }
});
