import { Router } from "express";
import bcrypt from "bcryptjs";
import { Op, QueryTypes, WhereOptions } from "sequelize";
import { randomUUID } from "node:crypto";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { CommitteeMember, ExecutiveAppointment, Membership, OrganizationParticipant, ProjectMember, Role, User, UserRole } from "../models";
import { sequelize } from "../config/database";
import { isEligibleYouthBirthDate, youthAgeValidationMessage } from "../shared/youth-age";
import { createAccountSchema, createParticipantSchema, listParticipantsSchema, updateParticipantSchema } from "./members.schemas";

export const membersRouter = Router();
membersRouter.use(authenticate);

const publicFields = ["id", "fullName", "email", "phone", "birthDate", "status", "membershipId", "joinedAt", "createdAt", "updatedAt"];

membersRouter.get("/", requirePermission("members.read"), requireRole("ADMIN", "DIRECTOR", "VICE_DIRECTOR", "SECRETARY"), async (req, res) => {
  const parsed = listParticipantsSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Parâmetros de pesquisa inválidos.", details: parsed.error.flatten() } });
  const { q, status, page, pageSize } = parsed.data;
  const where: WhereOptions = { organizationId: req.auth!.organizationId };
  if (status !== "ALL") where.status = status;
  if (q) Object.assign(where, { [Op.or]: [
    { fullName: { [Op.iLike]: `%${q}%` } },
    { email: { [Op.iLike]: `%${q}%` } },
    { phone: { [Op.iLike]: `%${q}%` } }
  ] });
  try {
    const result = await OrganizationParticipant.findAndCountAll({
      where, attributes: publicFields, order: [["fullName", "ASC"]],
      limit: pageSize, offset: (page - 1) * pageSize
    });
    return res.json({ success: true, data: {
      items: result.rows, pagination: { page, pageSize, totalItems: result.count, totalPages: Math.ceil(result.count / pageSize) }
    } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "MEMBERS_LIST_FAILED", message: "Não foi possível carregar os membros." } });
  }
});

membersRouter.post("/", requirePermission("members.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = createParticipantSchema.safeParse(req.body);
  if (!parsed.success) {
    const birthDateError = parsed.error.issues.find(issue => issue.path[0] === "birthDate");
    return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: birthDateError?.message ?? "Dados do membro inválidos.", details: parsed.error.flatten() } });
  }
  try {
    if (parsed.data.email) {
      const existing = await OrganizationParticipant.findOne({ where: { organizationId: req.auth!.organizationId, email: { [Op.iLike]: parsed.data.email } } });
      if (existing) return res.status(409).json({ success: false, error: { code: "MEMBER_EMAIL_EXISTS", message: "Já existe um membro com este email nesta organização." } });
    }
    const member = await OrganizationParticipant.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, membershipId: null,
      fullName: parsed.data.fullName, email: parsed.data.email ?? null, phone: parsed.data.phone ?? null, birthDate: parsed.data.birthDate,
      status: "ACTIVE", joinedAt: parsed.data.joinedAt ? new Date(parsed.data.joinedAt) : new Date()
    });
    return res.status(201).json({ success: true, data: member });
  } catch {
    return res.status(500).json({ success: false, error: { code: "MEMBER_CREATE_FAILED", message: "Não foi possível registar o membro." } });
  }
});


membersRouter.post("/:id/account", requirePermission("users.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = createAccountSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Indique um email válido e uma palavra-passe temporária com pelo menos 12 caracteres.", details: parsed.error.flatten() } });
  try {
    const participant = await OrganizationParticipant.findOne({
      where: { id: req.params.id, organizationId: req.auth!.organizationId, status: "ACTIVE" }
    });
    if (!participant) return res.status(404).json({ success: false, error: { code: "MEMBER_NOT_FOUND", message: "Membro activo não encontrado." } });
    if (!participant.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    if (participant.membershipId) return res.status(409).json({ success: false, error: { code: "ACCOUNT_ALREADY_EXISTS", message: "Este membro já possui uma conta de acesso." } });
    const duplicate = await User.findOne({ where: { email: { [Op.iLike]: parsed.data.email } } });
    if (duplicate) return res.status(409).json({ success: false, error: { code: "USER_EMAIL_EXISTS", message: "Este email já está associado a uma conta. Utilize outro email." } });
    const [activeAppointments, committeeAssignments, projectAssignments] = await Promise.all([
      ExecutiveAppointment.findAll({
        where: { organizationId: req.auth!.organizationId, participantId: participant.id, status: "ACTIVE" },
        attributes: ["positionCode"]
      }),
      sequelize.query<{ functionTitle: string | null; isLeader: boolean }>(
        `SELECT cm.function_title AS "functionTitle", cm.is_leader AS "isLeader"
         FROM committee_members cm
         INNER JOIN committees c ON c.id = cm.committee_id
           AND c.organization_id = cm.organization_id
         WHERE cm.organization_id = :organizationId
           AND cm.participant_id = :participantId
           AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE'`,
        { replacements: { organizationId: req.auth!.organizationId, participantId: participant.id }, type: QueryTypes.SELECT }
      ),
      ProjectMember.findAll({
        where: { organizationId: req.auth!.organizationId, participantId: participant.id, status: "ACTIVE", assignmentRole: "COORDINATOR" },
        attributes: ["id"]
      })
    ]);
    const roleCodes = new Set<string>();
    for (const appointment of activeAppointments) {
      const code = appointment.get("positionCode") as string;
      roleCodes.add(code === "EXECUTIVE_MEMBER" ? "COLLABORATOR" : code);
    }
    if (committeeAssignments.some(item => Boolean(item.isLeader))) roleCodes.add("COMMITTEE_COORDINATOR");
    if (committeeAssignments.some(item => /secret[aá]ri[oa]/i.test(item.functionTitle ?? ""))) roleCodes.add("COMMITTEE_SECRETARY");
    if (projectAssignments.length) roleCodes.add("PROJECT_COORDINATOR");
    if (!roleCodes.size) roleCodes.add("COLLABORATOR");

    const roles = await Role.findAll({ where: { code: Array.from(roleCodes) } });
    if (roles.length !== roleCodes.size) throw new Error("Um ou mais perfis de acesso necessários não estão configurados. Execute o seed de permissões.");
    const result = await sequelize.transaction(async transaction => {
      const user = await User.create({
        id: randomUUID(), fullName: participant.fullName, email: parsed.data.email,
        passwordHash: await bcrypt.hash(parsed.data.temporaryPassword, 12),
        status: "ACTIVE", mustChangePassword: true, emailVerifiedAt: null, lastLoginAt: null
      }, { transaction });
      const membership = await Membership.create({
        id: randomUUID(), organizationId: req.auth!.organizationId, userId: user.id,
        status: "ACTIVE", joinedAt: new Date()
      }, { transaction });
      for (const role of roles) {
        await UserRole.create({
          id: randomUUID(), organizationId: req.auth!.organizationId, membershipId: membership.id,
          roleId: role.id, isDirector: false, isActive: true, assignedBy: req.auth!.userId,
          assignedAt: new Date(), revokedAt: null
        }, { transaction });
      }
      await participant.update({ membershipId: membership.id, email: parsed.data.email }, { transaction });
      return { userId: user.id, membershipId: membership.id, email: user.email, mustChangePassword: true };
    });
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("users_email_key") || message.includes("duplicate key")) {
      return res.status(409).json({ success: false, error: { code: "USER_EMAIL_EXISTS", message: "Este email já está associado a uma conta." } });
    }
    return res.status(500).json({ success: false, error: { code: "ACCOUNT_CREATE_FAILED", message: "Não foi possível criar a conta de acesso." } });
  }
});

membersRouter.get("/:id", requirePermission("members.read"), requireRole("ADMIN", "DIRECTOR", "VICE_DIRECTOR", "SECRETARY"), async (req, res) => {
  try {
    const member = await OrganizationParticipant.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId }, attributes: publicFields });
    if (!member) return res.status(404).json({ success: false, error: { code: "MEMBER_NOT_FOUND", message: "Membro não encontrado." } });
    return res.json({ success: true, data: member });
  } catch {
    return res.status(500).json({ success: false, error: { code: "MEMBER_READ_FAILED", message: "Não foi possível consultar o membro." } });
  }
});

membersRouter.patch("/:id", requirePermission("members.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = updateParticipantSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados de actualização inválidos.", details: parsed.error.flatten() } });
  try {
    const member = await OrganizationParticipant.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!member) return res.status(404).json({ success: false, error: { code: "MEMBER_NOT_FOUND", message: "Membro não encontrado." } });
    if (parsed.data.birthDate && parsed.data.birthDate !== String(member.birthDate ?? "").slice(0, 10) && !isEligibleYouthBirthDate(parsed.data.birthDate)) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    if (parsed.data.email) {
      const existing = await OrganizationParticipant.findOne({
        where: { organizationId: req.auth!.organizationId, id: { [Op.ne]: member.id }, email: { [Op.iLike]: parsed.data.email } }
      });
      if (existing) return res.status(409).json({ success: false, error: { code: "MEMBER_EMAIL_EXISTS", message: "Já existe outro membro com este email nesta organização." } });
    }
    await member.update(parsed.data);
    return res.json({ success: true, data: member });
  } catch {
    return res.status(500).json({ success: false, error: { code: "MEMBER_UPDATE_FAILED", message: "Não foi possível actualizar o membro." } });
  }
});
