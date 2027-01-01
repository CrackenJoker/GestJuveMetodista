import { Router } from "express";
import { Op, WhereOptions } from "sequelize";
import { randomUUID } from "node:crypto";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { Committee, CommitteeMember, OrganizationParticipant } from "../models";
import { sequelize } from "../config/database";
import { addCommitteeMemberSchema, createCommitteeSchema, listCommitteesSchema, updateCommitteeMemberSchema, updateCommitteeSchema } from "./committees.schemas";

export const committeesRouter = Router();
committeesRouter.use(authenticate);

const committeeAttributes = ["id", "name", "description", "committeeTypeCode", "status", "createdAt", "updatedAt"];
const assignmentAttributes = ["id", "functionTitle", "isLeader", "status", "joinedAt", "leftAt"];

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
    // No formulário semanal, listar apenas comissões onde o utilizador tem associação activa.
    // A Direcção mantém acesso global; os restantes perfis ficam limitados às suas atribuições.
    if (req.query.scope === "weekly-update" && !req.auth!.roles.some(role => ["DIRECTOR", "VICE_DIRECTOR"].includes(role))) {
      const participant = await OrganizationParticipant.findOne({
        where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, status: "ACTIVE" },
        attributes: ["id"]
      });
      if (!participant) return res.json({ success: true, data: [] });
      const assignments = await CommitteeMember.findAll({
        where: { organizationId: req.auth!.organizationId, participantId: participant.id, status: "ACTIVE", isLeader: true },
        attributes: ["committeeId"]
      });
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

committeesRouter.post("/", requirePermission("committees.manage"), async (req, res) => {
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

committeesRouter.patch("/:id", requirePermission("committees.manage"), async (req, res) => {
  const parsed = updateCommitteeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    const committee = await Committee.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão não encontrada." } });
    if (parsed.data.name) {
      const duplicate = await Committee.findOne({ where: { organizationId: req.auth!.organizationId, id: { [Op.ne]: committee.id }, name: { [Op.iLike]: parsed.data.name } } });
      if (duplicate) return res.status(409).json({ success: false, error: { code: "COMMITTEE_EXISTS", message: "Já existe uma comissão com este nome." } });
    }
    await committee.update(parsed.data);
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
    await sequelize.transaction(async transaction => {
      const current = await CommitteeMember.findOne({ where: { committeeId: committee.id, organizationId: req.auth!.organizationId, isLeader: true, status: "ACTIVE" }, transaction });
      if (current?.participantId === participant.id) {
        await current.update({ functionTitle: parsed.data.functionTitle ?? current.functionTitle }, { transaction });
        return;
      }
      if (current) await current.update({ isLeader: false, status: "INACTIVE", leftAt: new Date() }, { transaction });
      const existing = await CommitteeMember.findOne({ where: { committeeId: committee.id, participantId: participant.id }, transaction });
      if (existing) await existing.update({ functionTitle: parsed.data.functionTitle ?? existing.functionTitle, isLeader: true, status: "ACTIVE", joinedAt: new Date(), leftAt: null }, { transaction });
      else await CommitteeMember.create({ id: randomUUID(), organizationId: req.auth!.organizationId, committeeId: committee.id, participantId: participant.id, functionTitle: parsed.data.functionTitle ?? null, isLeader: true, status: "ACTIVE", joinedAt: new Date(), leftAt: null }, { transaction });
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

committeesRouter.post("/:id/members", requirePermission("committees.manage"), async (req, res) => {
  const parsed = addCommitteeMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados do membro inválidos.", details: parsed.error.flatten() } });
  try {
    const committee = await Committee.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!committee) return res.status(404).json({ success: false, error: { code: "COMMITTEE_NOT_FOUND", message: "Comissão activa não encontrada." } });
    const participant = await OrganizationParticipant.findOne({ where: { id: parsed.data.participantId, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!participant) return res.status(404).json({ success: false, error: { code: "PARTICIPANT_NOT_FOUND", message: "Membro activo não encontrado nesta organização." } });
    const existing = await CommitteeMember.findOne({ where: { committeeId: committee.id, participantId: participant.id } });
    if (existing) return res.status(409).json({ success: false, error: { code: "COMMITTEE_MEMBER_EXISTS", message: "Esta pessoa já tem um registo nesta comissão." } });
    const assignment = await sequelize.transaction(async transaction => {
      if (parsed.data.isLeader) await CommitteeMember.update({ isLeader: false }, { where: { committeeId: committee.id, isLeader: true, status: "ACTIVE" }, transaction });
      return CommitteeMember.create({
        id: randomUUID(), organizationId: req.auth!.organizationId, committeeId: committee.id,
        participantId: participant.id, functionTitle: parsed.data.functionTitle ?? null,
        isLeader: parsed.data.isLeader, status: "ACTIVE", joinedAt: new Date()
      }, { transaction });
    });
    return res.status(201).json({ success: true, data: assignment });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_MEMBER_ADD_FAILED", message: "Não foi possível associar o membro à comissão." } });
  }
});

committeesRouter.patch("/:id/members/:assignmentId", requirePermission("committees.manage"), async (req, res) => {
  const parsed = updateCommitteeMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    const assignment = await CommitteeMember.findOne({ where: { id: req.params.assignmentId, committeeId: req.params.id, organizationId: req.auth!.organizationId } });
    if (!assignment) return res.status(404).json({ success: false, error: { code: "COMMITTEE_MEMBER_NOT_FOUND", message: "Associação não encontrada." } });
    await sequelize.transaction(async transaction => {
      if (parsed.data.isLeader) await CommitteeMember.update({ isLeader: false }, { where: { committeeId: req.params.id, id: { [Op.ne]: assignment.id }, isLeader: true, status: "ACTIVE" }, transaction });
      await assignment.update({ ...parsed.data, ...(parsed.data.status === "INACTIVE" ? { isLeader: false, leftAt: new Date() } : {}) }, { transaction });
    });
    return res.json({ success: true, data: assignment });
  } catch {
    return res.status(500).json({ success: false, error: { code: "COMMITTEE_MEMBER_UPDATE_FAILED", message: "Não foi possível actualizar a associação." } });
  }
});
