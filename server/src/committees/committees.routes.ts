import { Router } from "express";
import { Op, QueryTypes, WhereOptions } from "sequelize";
import type { Transaction } from "sequelize";
import { randomUUID } from "node:crypto";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { Committee, CommitteeMember, OrganizationParticipant, Role, UserRole } from "../models";
import { sequelize } from "../config/database";
import { isEligibleYouthBirthDate, youthAgeValidationMessage } from "../shared/youth-age";
import { addCommitteeMemberSchema, createCommitteeSchema, listCommitteesSchema, updateCommitteeMemberSchema, updateCommitteeSchema } from "./committees.schemas";

export const committeesRouter = Router();
committeesRouter.use(authenticate);

const committeeAttributes = ["id", "name", "description", "committeeTypeCode", "status", "createdAt", "updatedAt"];
const assignmentAttributes = ["id", "functionTitle", "isLeader", "status", "joinedAt", "leftAt"];
const globalCommitteeReaders = ["ADMIN", "DIRECTOR", "VICE_DIRECTOR"];
const committeeRoleCodes = ["COMMITTEE_COORDINATOR", "COMMITTEE_SECRETARY"] as const;

async function syncCommitteeAccessRoles(
  organizationId: string,
  participantId: string,
  assignedBy: string,
  transaction: Transaction
): Promise<void> {
  const participant = await OrganizationParticipant.findOne({
    where: { id: participantId, organizationId },
    attributes: ["id", "membershipId"],
    transaction
  });
  if (!participant?.membershipId) return;

  const assignments = await sequelize.query<{ isLeader: boolean; functionTitle: string | null }>(
    `SELECT cm.is_leader AS "isLeader", cm.function_title AS "functionTitle"
     FROM committee_members cm
     INNER JOIN committees c ON c.id = cm.committee_id
       AND c.organization_id = cm.organization_id
     WHERE cm.organization_id = :organizationId
       AND cm.participant_id = :participantId
       AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE'`,
    { replacements: { organizationId, participantId }, type: QueryTypes.SELECT, transaction }
  );

  const desired = new Set<string>();
  if (assignments.some(item => item.isLeader)) desired.add("COMMITTEE_COORDINATOR");
  if (assignments.some(item => /secret[aá]ri[oa]/i.test(item.functionTitle ?? ""))) desired.add("COMMITTEE_SECRETARY");

  const roles = await Role.findAll({ where: { code: [...committeeRoleCodes] }, transaction });
  for (const code of committeeRoleCodes) {
    const role = roles.find(item => item.code === code);
    if (!role) throw new Error(`Perfil de acesso não configurado: ${code}. Execute o seed de permissões.`);
    const roleAssignment = await UserRole.findOne({
      where: { organizationId, membershipId: participant.membershipId, roleId: role.id },
      transaction
    });
    if (desired.has(code) && !roleAssignment) {
      await UserRole.create({
        id: randomUUID(), organizationId, membershipId: participant.membershipId,
        roleId: role.id, isDirector: false, isActive: true, assignedBy,
        assignedAt: new Date(), revokedAt: null
      }, { transaction });
    } else if (desired.has(code) && roleAssignment && !roleAssignment.isActive) {
      await roleAssignment.update({ isActive: true, revokedAt: null, assignedBy, assignedAt: new Date() }, { transaction });
    } else if (!desired.has(code) && roleAssignment?.isActive) {
      await roleAssignment.update({ isActive: false, revokedAt: new Date() }, { transaction });
    }
  }
}

async function canReadCommittee(req: import("express").Request, committeeId: string): Promise<boolean> {
  if (req.auth!.roles.some(role => globalCommitteeReaders.includes(role))) return true;
  const participant = await OrganizationParticipant.findOne({
    where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, status: "ACTIVE" },
    attributes: ["id"]
  });
  if (!participant) return false;
  const assignmentWhere: WhereOptions = {
    organizationId: req.auth!.organizationId, committeeId, participantId: participant.id, status: "ACTIVE",
    [Op.or]: [
      ...(req.auth!.roles.includes("COMMITTEE_COORDINATOR") ? [{ isLeader: true }] : []),
      ...(req.auth!.roles.includes("COMMITTEE_SECRETARY") ? [{ functionTitle: { [Op.iLike]: "%secret%" } }] : [])
    ]
  };
  if (!req.auth!.roles.some(role => ["COMMITTEE_COORDINATOR", "COMMITTEE_SECRETARY"].includes(role))) return false;
  return Boolean(await CommitteeMember.findOne({ where: assignmentWhere, attributes: ["id"] }));
}


committeesRouter.get("/", requirePermission("committees.read"), async (req, res) => {
  const parsed = listCommitteesSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Filtros inválidos." } });
  const where: WhereOptions = { organizationId: req.auth!.organizationId };
  if (parsed.data.status !== "ALL") where.status = parsed.data.status;
  if (parsed.data.q) Object.assign(where, { [Op.or]: [
    { name: { [Op.iLike]: `%${parsed.data.q}%` } },
    { description: { [Op.iLike]: `%${parsed.data.q}%` } }
  ] });
  try {
    // Perfis de comissão só consultam as comissões às quais estão formalmente associados.
    // O escopo semanal é ainda mais restrito: apenas responsáveis podem lançar actualizações.
    if (!req.auth!.roles.some(role => globalCommitteeReaders.includes(role))) {
      const participant = await OrganizationParticipant.findOne({
        where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, status: "ACTIVE" },
        attributes: ["id"]
      });
      if (!participant) return res.json({ success: true, data: [] });
      if (req.query.scope === "weekly-update" && req.auth!.roles.includes("COMMITTEE_SECRETARY") && !req.auth!.roles.includes("COMMITTEE_COORDINATOR")) return res.json({ success: true, data: [] });
      const assignmentWhere: WhereOptions = {
        organizationId: req.auth!.organizationId, participantId: participant.id, status: "ACTIVE",
        [Op.or]: [
          ...(req.auth!.roles.includes("COMMITTEE_COORDINATOR") ? [{ isLeader: true }] : []),
          ...(req.auth!.roles.includes("COMMITTEE_SECRETARY") && req.query.scope !== "weekly-update" ? [{ functionTitle: { [Op.iLike]: "%secret%" } }] : [])
        ]
      };
      const assignments = await CommitteeMember.findAll({ where: assignmentWhere, attributes: ["committeeId"] });
      where.id = { [Op.in]: assignments.map(item => item.get("committeeId") as string) };
    }
    const rows = await Committee.findAll({
      where, attributes: committeeAttributes, order: [["name", "ASC"]],
      include: [{ model: CommitteeMember, as: "members", attributes: ["id", "isLeader", "status"], required: false, where: { status: "ACTIVE" } }]
    });
    return res.json({ success: true, data: rows.map(row => {
      const item = row.toJSON() as Record<string, unknown> & { members?: unknown[] };
      return { ...item, activeMemberCount: item.members?.length ?? 0, members: undefined };
    }) });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEES_LIST_FAILED", message: "Não foi possível carregar as comissões." } });
  }
});

committeesRouter.post("/", requirePermission("committees.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = createCommitteeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados da comissão inválidos.", details: parsed.error.flatten() } });
  try {
    const duplicate = await Committee.findOne({ where: { organizationId: req.auth!.organizationId, name: { [Op.iLike]: parsed.data.name } } });
    if (duplicate) return res.status(409).json({ success: false, error: { code: "COMMITTEE_EXISTS", message: "Já existe uma comissão com este nome." } });
    const committee = await Committee.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, name: parsed.data.name,
      description: parsed.data.description ?? null, committeeTypeCode: parsed.data.committeeTypeCode ?? null, status: "ACTIVE", createdBy: req.auth!.userId
    });
    return res.status(201).json({ success: true, data: committee });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_CREATE_FAILED", message: "Não foi possível criar a comissão." } });
  }
});

committeesRouter.get("/:id", requirePermission("committees.read"), async (req, res) => {
  try {
    if (!await canReadCommittee(req, req.params.id)) return res.status(403).json({ success: false, error: { code: "COMMITTEE_ACCESS_DENIED", message: "Não tem acesso a esta comissão." } });
    const committee = await Committee.findOne({
      where: { id: req.params.id, organizationId: req.auth!.organizationId },
      attributes: committeeAttributes,
      include: [{ model: CommitteeMember, as: "members", attributes: assignmentAttributes, where: { status: "ACTIVE" }, required: false,
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "phone", "status"] }] }]
    });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão não encontrada." } });
    return res.json({ success: true, data: committee });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_READ_FAILED", message: "Não foi possível consultar a comissão." } });
  }
});

committeesRouter.get("/:id/dashboard", requirePermission("committees.read"), async (req, res) => {
  try {
    if (!await canReadCommittee(req, req.params.id)) {
      return res.status(403).json({ success: false, error: { code: "COMMITTEE_ACCESS_DENIED", message: "Não tem acesso a esta comissão." } });
    }
    const committee = await Committee.findOne({
      where: { id: req.params.id, organizationId: req.auth!.organizationId },
      attributes: ["id"]
    });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão não encontrada." } });
    const rows = await sequelize.query<{
      totalUpdates: number; approvedUpdates: number; pendingUpdates: number;
      returnedUpdates: number; lateUpdates: number; totalActivities: number;
      completedActivities: number; plannedActivities: number; lastApprovedPeriod: string | null;
    }>(
      `SELECT
        COUNT(DISTINCT wu.id)::int AS "totalUpdates",
        COUNT(DISTINCT wu.id) FILTER (WHERE wu.status = 'APPROVED')::int AS "approvedUpdates",
        COUNT(DISTINCT wu.id) FILTER (WHERE wu.status = 'SUBMITTED')::int AS "pendingUpdates",
        COUNT(DISTINCT wu.id) FILTER (WHERE wu.status = 'RETURNED')::int AS "returnedUpdates",
        COUNT(DISTINCT wu.id) FILTER (WHERE wu.is_late = TRUE)::int AS "lateUpdates",
        COUNT(wa.id) FILTER (WHERE wu.status = 'APPROVED')::int AS "totalActivities",
        COUNT(wa.id) FILTER (WHERE wu.status = 'APPROVED' AND wa.status = 'COMPLETED')::int AS "completedActivities",
        COUNT(wa.id) FILTER (WHERE wu.status = 'APPROVED' AND wa.status = 'PLANNED')::int AS "plannedActivities",
        MAX(wu.period_end) FILTER (WHERE wu.status = 'APPROVED') AS "lastApprovedPeriod"
       FROM weekly_updates wu
       LEFT JOIN weekly_activities wa ON wa.weekly_update_id = wu.id
         AND wa.organization_id = wu.organization_id
       WHERE wu.organization_id = :organizationId
         AND wu.source_type = 'COMMITTEE' AND wu.source_id = :committeeId`,
      { replacements: { organizationId: req.auth!.organizationId, committeeId: req.params.id }, type: QueryTypes.SELECT }
    );
    const metrics = rows[0];
    const totalActivities = Number(metrics?.totalActivities ?? 0);
    const completedActivities = Number(metrics?.completedActivities ?? 0);
    return res.json({
      success: true,
      data: {
        ...metrics,
        executionRate: totalActivities > 0 ? Math.round(completedActivities / totalActivities * 100) : 0
      }
    });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_DASHBOARD_FAILED", message: "Não foi possível carregar os indicadores da comissão." } });
  }
});

committeesRouter.patch("/:id", requirePermission("committees.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = updateCommitteeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    const committee = await Committee.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão não encontrada." } });
    if (parsed.data.name) {
      const duplicate = await Committee.findOne({ where: { organizationId: req.auth!.organizationId, id: { [Op.ne]: committee.id }, name: { [Op.iLike]: parsed.data.name } } });
      if (duplicate) return res.status(409).json({ success: false, error: { code: "COMMITTEE_EXISTS", message: "Já existe uma comissão com este nome." } });
    }
    await sequelize.transaction(async transaction => {
      await committee.update(parsed.data, { transaction });
      if (parsed.data.status) {
        const assignments = await CommitteeMember.findAll({
          where: { organizationId: req.auth!.organizationId, committeeId: committee.id },
          attributes: ["participantId"], transaction
        });
        for (const participantId of new Set(assignments.map(item => item.participantId))) {
          await syncCommitteeAccessRoles(req.auth!.organizationId, participantId, req.auth!.userId, transaction);
        }
      }
    });
    return res.json({ success: true, data: committee });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_UPDATE_FAILED", message: "Não foi possível actualizar a comissão." } });
  }
});


committeesRouter.patch("/:id/responsible", requirePermission("committees.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = addCommitteeMemberSchema.pick({ participantId: true, functionTitle: true }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Seleccione um responsável válido." } });
  try {
    const committee = await Committee.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão activa não encontrada." } });
    const participant = await OrganizationParticipant.findOne({ where: { id: parsed.data.participantId, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!participant) return res.status(404).json({ success: false, error: { code: "PARTICIPANT_NOT_FOUND", message: "Membro activo não encontrado nesta organização." } });
    if (!participant.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    await sequelize.transaction(async transaction => {
      const current = await CommitteeMember.findOne({ where: { committeeId: committee.id, organizationId: req.auth!.organizationId, isLeader: true, status: "ACTIVE" }, transaction });
      const affectedParticipants = new Set<string>([participant.id]);
      if (current) affectedParticipants.add(current.participantId);
      if (current?.participantId === participant.id) {
        await current.update({ functionTitle: parsed.data.functionTitle ?? current.functionTitle }, { transaction });
      } else {
        if (current) await current.update({ isLeader: false, status: "INACTIVE", leftAt: new Date() }, { transaction });
        const existing = await CommitteeMember.findOne({ where: { committeeId: committee.id, participantId: participant.id }, transaction });
        if (existing) await existing.update({ functionTitle: parsed.data.functionTitle ?? existing.functionTitle, isLeader: true, status: "ACTIVE", joinedAt: new Date(), leftAt: null }, { transaction });
        else await CommitteeMember.create({ id: randomUUID(), organizationId: req.auth!.organizationId, committeeId: committee.id, participantId: participant.id, functionTitle: parsed.data.functionTitle ?? null, isLeader: true, status: "ACTIVE", joinedAt: new Date(), leftAt: null }, { transaction });
      }
      for (const affectedId of affectedParticipants) {
        await syncCommitteeAccessRoles(req.auth!.organizationId, affectedId, req.auth!.userId, transaction);
      }
    });
    const result = await Committee.findByPk(committee.id, {
      attributes: committeeAttributes,
      include: [{ model: CommitteeMember, as: "members", attributes: assignmentAttributes, where: { status: "ACTIVE" }, required: false,
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "phone", "status"] }] }]
    });
    return res.json({ success: true, data: result });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_RESPONSIBLE_CHANGE_FAILED", message: "Não foi possível alterar o responsável da comissão." } });
  }
});

committeesRouter.post("/:id/members", requirePermission("committees.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = addCommitteeMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados do membro inválidos.", details: parsed.error.flatten() } });
  try {
    const committee = await Committee.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão activa não encontrada." } });
    const participant = await OrganizationParticipant.findOne({ where: { id: parsed.data.participantId, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!participant) return res.status(404).json({ success: false, error: { code: "PARTICIPANT_NOT_FOUND", message: "Membro activo não encontrado nesta organização." } });
    if (!participant.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    const existing = await CommitteeMember.findOne({ where: { committeeId: committee.id, participantId: participant.id } });
    if (existing?.status === "ACTIVE") return res.status(409).json({ success: false, error: { code: "COMMITTEE_MEMBER_EXISTS", message: "Esta pessoa já está activa nesta comissão." } });
    const assignment = await sequelize.transaction(async transaction => {
      const affectedParticipants = new Set<string>([participant.id]);
      if (parsed.data.isLeader) {
        const previousLeaders = await CommitteeMember.findAll({
          where: { organizationId: req.auth!.organizationId, committeeId: committee.id, isLeader: true, status: "ACTIVE" },
          attributes: ["participantId"], transaction
        });
        for (const previous of previousLeaders) affectedParticipants.add(previous.participantId);
        await CommitteeMember.update({ isLeader: false }, {
          where: { organizationId: req.auth!.organizationId, committeeId: committee.id, isLeader: true, status: "ACTIVE" }, transaction
        });
      }
      const created = existing
        ? await existing.update({
            functionTitle: parsed.data.functionTitle ?? null, isLeader: parsed.data.isLeader,
            status: "ACTIVE", joinedAt: new Date(), leftAt: null
          }, { transaction })
        : await CommitteeMember.create({
            id: randomUUID(), organizationId: req.auth!.organizationId, committeeId: committee.id,
            participantId: participant.id, functionTitle: parsed.data.functionTitle ?? null,
            isLeader: parsed.data.isLeader, status: "ACTIVE", joinedAt: new Date(), leftAt: null
          }, { transaction });
      for (const affectedId of affectedParticipants) {
        await syncCommitteeAccessRoles(req.auth!.organizationId, affectedId, req.auth!.userId, transaction);
      }
      return created;
    });
    return res.status(201).json({ success: true, data: assignment });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_MEMBER_ADD_FAILED", message: "Não foi possível associar o membro à comissão." } });
  }
});

committeesRouter.patch("/:id/members/:assignmentId", requirePermission("committees.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = updateCommitteeMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    const assignment = await CommitteeMember.findOne({ where: { id: req.params.assignmentId, committeeId: req.params.id, organizationId: req.auth!.organizationId } });
    if (!assignment) return res.status(404).json({ success: false, error: { code: "COMMITTEE_MEMBER_NOT_FOUND", message: "Associação não encontrada." } });
    const isTakingYouthRole = parsed.data.isLeader === true
      || parsed.data.status === "ACTIVE"
      || Boolean(parsed.data.functionTitle && /secret[aá]ri[oa]/i.test(parsed.data.functionTitle));
    if (isTakingYouthRole) {
      const participant = await OrganizationParticipant.findOne({
        where: { id: assignment.participantId, organizationId: req.auth!.organizationId },
        attributes: ["birthDate"]
      });
      if (!participant?.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) {
        return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
      }
    }

    await sequelize.transaction(async transaction => {
      if (parsed.data.isLeader) await CommitteeMember.update({ isLeader: false }, { where: { committeeId: req.params.id, id: { [Op.ne]: assignment.id }, isLeader: true, status: "ACTIVE" }, transaction });
      await assignment.update({ ...parsed.data, ...(parsed.data.status === "INACTIVE" ? { isLeader: false, leftAt: new Date() } : {}) }, { transaction });
      await syncCommitteeAccessRoles(req.auth!.organizationId, assignment.participantId, req.auth!.userId, transaction);
    });
    return res.json({ success: true, data: assignment });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_MEMBER_UPDATE_FAILED", message: "Não foi possível actualizar a associação." } });
  }
});
