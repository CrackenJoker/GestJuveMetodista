import { Router } from "express";
import { Op, WhereOptions } from "sequelize";
import { randomUUID } from "node:crypto";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { OrganizationParticipant, Project, ProjectMember, Role, UserRole } from "../models";
import { sequelize } from "../config/database";
import { isEligibleYouthBirthDate, youthAgeValidationMessage } from "../shared/youth-age";
import { addProjectMemberSchema, createProjectSchema, listProjectsSchema, updateProjectSchema } from "./projects.schemas";

export const projectsRouter = Router();
projectsRouter.use(authenticate);

const projectFields = ["id", "name", "description", "objectives", "status", "startDate", "endDate", "createdAt", "updatedAt"];
const memberFields = ["id", "assignmentRole", "status", "joinedAt", "leftAt"];

async function canManageProject(projectId: string, organizationId: string, membershipId: string, roles: string[]): Promise<boolean> {
  if (roles.some(role => ["DIRECTOR", "VICE_DIRECTOR"].includes(role))) return true;
  const participant = await OrganizationParticipant.findOne({ where: { organizationId, membershipId }, attributes: ["id"] });
  if (!participant) return false;
  return Boolean(await ProjectMember.findOne({
    where: { projectId, organizationId, participantId: participant.id, assignmentRole: "COORDINATOR", status: "ACTIVE" },
    attributes: ["id"]
  }));
}

function canSeeAllProjects(roles: string[]): boolean {
  return roles.some(role => ["DIRECTOR", "VICE_DIRECTOR"].includes(role));
}

projectsRouter.get("/", requirePermission("projects.read"), async (req, res) => {
  const parsed = listProjectsSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Filtros inválidos." } });
  const where: WhereOptions = { organizationId: req.auth!.organizationId };
  if (parsed.data.status !== "ALL") where.status = parsed.data.status;
  if (parsed.data.q) Object.assign(where, { [Op.or]: [
    { name: { [Op.iLike]: `%${parsed.data.q}%` } },
    { description: { [Op.iLike]: `%${parsed.data.q}%` } }
  ] });
  try {
    if (req.query.scope === "weekly-update" || !canSeeAllProjects(req.auth!.roles)) {
      const participant = await OrganizationParticipant.findOne({ where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId, status: "ACTIVE" }, attributes: ["id"] });
      if (!participant) return res.json({ success: true, data: [] });
      const assignments = await ProjectMember.findAll({ where: { organizationId: req.auth!.organizationId, participantId: participant.id, status: "ACTIVE", assignmentRole: "COORDINATOR" }, attributes: ["projectId"] });
      const ids = assignments.map(item => item.projectId);
      where.id = { [Op.in]: ids };
    }
    const rows = await Project.findAll({
      where, attributes: projectFields, order: [["updatedAt", "DESC"]],
      include: [{ model: ProjectMember, as: "members", attributes: memberFields, where: { status: "ACTIVE" }, required: false,
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "membershipId"] }] }]
    });
    return res.json({ success: true, data: rows });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECTS_LIST_FAILED", message: "Não foi possível carregar os projectos." } });
  }
});

projectsRouter.post("/", requirePermission("projects.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados do projecto inválidos.", details: parsed.error.flatten() } });
  try {
    const coordinator = await OrganizationParticipant.findOne({
      where: { id: parsed.data.coordinatorParticipantId, organizationId: req.auth!.organizationId, status: "ACTIVE" }
    });
    if (!coordinator) return res.status(404).json({ success: false, error: { code: "COORDINATOR_NOT_FOUND", message: "Coordenador activo não encontrado nesta organização." } });
    if (!coordinator.birthDate || !isEligibleYouthBirthDate(String(coordinator.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    const duplicate = await Project.findOne({ where: { organizationId: req.auth!.organizationId, name: { [Op.iLike]: parsed.data.name } } });
    if (duplicate) return res.status(409).json({ success: false, error: { code: "PROJECT_EXISTS", message: "Já existe um projecto com este nome." } });
    const project = await sequelize.transaction(async transaction => {
      const created = await Project.create({
        id: randomUUID(), organizationId: req.auth!.organizationId, name: parsed.data.name,
        description: parsed.data.description ?? null, objectives: parsed.data.objectives ?? null,
        status: "PLANNED", startDate: parsed.data.startDate ?? null, endDate: parsed.data.endDate ?? null,
        createdBy: req.auth!.userId
      }, { transaction });
      await ProjectMember.create({
        id: randomUUID(), organizationId: req.auth!.organizationId, projectId: created.id,
        participantId: coordinator.id, assignmentRole: "COORDINATOR", status: "ACTIVE",
        joinedAt: new Date(), leftAt: null
      }, { transaction });
      if (coordinator.membershipId) {
        const coordinatorRole = await Role.findOne({ where: { code: "PROJECT_COORDINATOR" }, transaction });
        if (!coordinatorRole) throw new Error("Perfil de coordenador de projecto não encontrado.");
        const [assignment] = await UserRole.findOrCreate({
          where: { organizationId: req.auth!.organizationId, membershipId: coordinator.membershipId, roleId: coordinatorRole.id },
          defaults: { id: randomUUID(), organizationId: req.auth!.organizationId, membershipId: coordinator.membershipId, roleId: coordinatorRole.id, isDirector: false, isActive: true, assignedBy: req.auth!.userId, assignedAt: new Date(), revokedAt: null },
          transaction
        });
        if (!assignment.isActive) await assignment.update({ isActive: true, assignedBy: req.auth!.userId, assignedAt: new Date(), revokedAt: null }, { transaction });
      }
      return created;
    });
    const result = await Project.findByPk(project.id, {
      attributes: projectFields,
      include: [{ model: ProjectMember, as: "members", attributes: memberFields, where: { status: "ACTIVE" }, required: false,
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "membershipId"] }] }]
    });
    return res.status(201).json({ success: true, data: result });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECT_CREATE_FAILED", message: "Não foi possível criar o projecto." } });
  }
});

projectsRouter.get("/:id", requirePermission("projects.read"), async (req, res) => {
  try {
    const project = await Project.findOne({
      where: { id: req.params.id, organizationId: req.auth!.organizationId }, attributes: projectFields,
      include: [{ model: ProjectMember, as: "members", attributes: memberFields, where: { status: "ACTIVE" }, required: false,
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "membershipId"] }] }]
    });
    if (!project) return res.status(404).json({ success: false, error: { code: "PROJECT_NOT_FOUND", message: "Projecto não encontrado." } });
    if (!canSeeAllProjects(req.auth!.roles) && !(await canManageProject(project.id, req.auth!.organizationId, req.auth!.membershipId, req.auth!.roles))) {
      const participant = await OrganizationParticipant.findOne({ where: { organizationId: req.auth!.organizationId, membershipId: req.auth!.membershipId }, attributes: ["id"] });
      const assignment = participant && await ProjectMember.findOne({ where: { projectId: project.id, participantId: participant.id, status: "ACTIVE" }, attributes: ["id"] });
      if (!assignment) return res.status(403).json({ success: false, error: { code: "PROJECT_ACCESS_DENIED", message: "Não tem acesso a este projecto." } });
    }
    return res.json({ success: true, data: project });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECT_READ_FAILED", message: "Não foi possível consultar o projecto." } });
  }
});

projectsRouter.patch("/:id", requirePermission("projects.manage"), async (req, res) => {
  const parsed = updateProjectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados inválidos.", details: parsed.error.flatten() } });
  try {
    const project = await Project.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!project) return res.status(404).json({ success: false, error: { code: "PROJECT_NOT_FOUND", message: "Projecto não encontrado." } });
    if (!(await canManageProject(project.id, req.auth!.organizationId, req.auth!.membershipId, req.auth!.roles))) {
      return res.status(403).json({ success: false, error: { code: "PROJECT_MANAGEMENT_DENIED", message: "Só a Direcção ou o coordenador deste projecto pode alterá-lo." } });
    }
    if (parsed.data.name) {
      const duplicate = await Project.findOne({ where: { organizationId: req.auth!.organizationId, id: { [Op.ne]: project.id }, name: { [Op.iLike]: parsed.data.name } } });
      if (duplicate) return res.status(409).json({ success: false, error: { code: "PROJECT_EXISTS", message: "Já existe um projecto com este nome." } });
    }
    await project.update(parsed.data);
    return res.json({ success: true, data: project });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECT_UPDATE_FAILED", message: "Não foi possível actualizar o projecto." } });
  }
});


projectsRouter.patch("/:id/coordinator", requirePermission("projects.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = addProjectMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Seleccione um coordenador válido." } });
  try {
    const project = await Project.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!project) return res.status(404).json({ success: false, error: { code: "PROJECT_NOT_FOUND", message: "Projecto não encontrado." } });
    const participant = await OrganizationParticipant.findOne({ where: { id: parsed.data.participantId, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!participant) return res.status(404).json({ success: false, error: { code: "PARTICIPANT_NOT_FOUND", message: "Membro activo não encontrado nesta organização." } });
    if (!participant.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    await sequelize.transaction(async transaction => {
      const current = await ProjectMember.findOne({ where: { projectId: project.id, organizationId: req.auth!.organizationId, assignmentRole: "COORDINATOR", status: "ACTIVE" }, transaction });
      if (current?.participantId === participant.id) return;
      if (current) await current.update({ status: "INACTIVE", leftAt: new Date() }, { transaction });
      const existing = await ProjectMember.findOne({ where: { projectId: project.id, participantId: participant.id, status: "ACTIVE" }, transaction });
      if (existing) await existing.update({ assignmentRole: "COORDINATOR", joinedAt: new Date(), leftAt: null }, { transaction });
      else await ProjectMember.create({ id: randomUUID(), organizationId: req.auth!.organizationId, projectId: project.id, participantId: participant.id, assignmentRole: "COORDINATOR", status: "ACTIVE", joinedAt: new Date(), leftAt: null }, { transaction });

      const coordinatorRole = await Role.findOne({ where: { code: "PROJECT_COORDINATOR" }, transaction });
      if (coordinatorRole && participant.membershipId) {
        const [assignment] = await UserRole.findOrCreate({
          where: { organizationId: req.auth!.organizationId, membershipId: participant.membershipId, roleId: coordinatorRole.id },
          defaults: { id: randomUUID(), organizationId: req.auth!.organizationId, membershipId: participant.membershipId, roleId: coordinatorRole.id, isDirector: false, isActive: true, assignedBy: req.auth!.userId, assignedAt: new Date(), revokedAt: null },
          transaction
        });
        if (!assignment.isActive) await assignment.update({ isActive: true, assignedBy: req.auth!.userId, assignedAt: new Date(), revokedAt: null }, { transaction });
      }
      if (current) {
        const oldParticipant = await OrganizationParticipant.findByPk(current.participantId, { transaction });
        if (oldParticipant?.membershipId && coordinatorRole) {
          const otherAssignments = await ProjectMember.count({ where: { organizationId: req.auth!.organizationId, participantId: oldParticipant.id, assignmentRole: "COORDINATOR", status: "ACTIVE" }, transaction });
          if (otherAssignments === 0) await UserRole.update({ isActive: false, revokedAt: new Date() }, { where: { organizationId: req.auth!.organizationId, membershipId: oldParticipant.membershipId, roleId: coordinatorRole.id, isActive: true }, transaction });
        }
      }
    });
    const result = await Project.findByPk(project.id, {
      attributes: projectFields,
      include: [{ model: ProjectMember, as: "members", attributes: memberFields, where: { status: "ACTIVE" }, required: false,
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "membershipId"] }] }]
    });
    return res.json({ success: true, data: result });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECT_COORDINATOR_CHANGE_FAILED", message: "Não foi possível alterar o coordenador." } });
  }
});

projectsRouter.post("/:id/members", requirePermission("projects.manage"), async (req, res) => {
  const parsed = addProjectMemberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados do membro inválidos.", details: parsed.error.flatten() } });
  try {
    const project = await Project.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!project) return res.status(404).json({ success: false, error: { code: "PROJECT_NOT_FOUND", message: "Projecto não encontrado." } });
    if (!(await canManageProject(project.id, req.auth!.organizationId, req.auth!.membershipId, req.auth!.roles))) {
      return res.status(403).json({ success: false, error: { code: "PROJECT_MANAGEMENT_DENIED", message: "Só a Direcção ou o coordenador deste projecto pode gerir a equipa." } });
    }
    const participant = await OrganizationParticipant.findOne({ where: { id: parsed.data.participantId, organizationId: req.auth!.organizationId, status: "ACTIVE" } });
    if (!participant) return res.status(404).json({ success: false, error: { code: "PARTICIPANT_NOT_FOUND", message: "Membro activo não encontrado nesta organização." } });
    if (!participant.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    const existing = await ProjectMember.findOne({ where: { projectId: project.id, participantId: participant.id, status: "ACTIVE" } });
    if (existing) return res.status(409).json({ success: false, error: { code: "PROJECT_MEMBER_EXISTS", message: "Esta pessoa já tem um registo neste projecto." } });
    const assignment = await ProjectMember.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, projectId: project.id,
      participantId: participant.id, assignmentRole: "COLLABORATOR", status: "ACTIVE",
      joinedAt: new Date(), leftAt: null
    });
    return res.status(201).json({ success: true, data: assignment });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECT_MEMBER_ADD_FAILED", message: "Não foi possível associar o colaborador." } });
  }
});

projectsRouter.post("/:id/members/:assignmentId/remove", requirePermission("projects.manage"), async (req, res) => {
  try {
    const project = await Project.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!project) return res.status(404).json({ success: false, error: { code: "PROJECT_NOT_FOUND", message: "Projecto não encontrado." } });
    if (!(await canManageProject(project.id, req.auth!.organizationId, req.auth!.membershipId, req.auth!.roles))) {
      return res.status(403).json({ success: false, error: { code: "PROJECT_MANAGEMENT_DENIED", message: "Só a Direcção ou o coordenador deste projecto pode gerir a equipa." } });
    }
    const assignment = await ProjectMember.findOne({ where: { id: req.params.assignmentId, projectId: project.id, organizationId: req.auth!.organizationId, assignmentRole: "COLLABORATOR", status: "ACTIVE" } });
    if (!assignment) return res.status(404).json({ success: false, error: { code: "PROJECT_MEMBER_NOT_FOUND", message: "Colaborador activo não encontrado." } });
    await assignment.update({ status: "INACTIVE", leftAt: new Date() });
    return res.json({ success: true, data: { id: assignment.id, status: "INACTIVE" } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "PROJECT_MEMBER_REMOVE_FAILED", message: "Não foi possível remover o colaborador." } });
  }
});
