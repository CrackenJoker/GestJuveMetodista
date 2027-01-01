import { Router } from "express";
import { Op, WhereOptions } from "sequelize";
import { randomUUID } from "node:crypto";
import { authenticate, requirePermission } from "../auth/auth.middleware";
import { OrganizationParticipant } from "../models";
import { createParticipantSchema, listParticipantsSchema, updateParticipantSchema } from "./members.schemas";

export const membersRouter = Router();
membersRouter.use(authenticate);

const publicFields = ["id", "fullName", "email", "phone", "status", "joinedAt", "createdAt", "updatedAt"];

membersRouter.get("/", requirePermission("members.read"), async (req, res) => {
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

membersRouter.post("/", requirePermission("members.manage"), async (req, res) => {
  const parsed = createParticipantSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados do membro inválidos.", details: parsed.error.flatten() } });
  try {
    if (parsed.data.email) {
      const existing = await OrganizationParticipant.findOne({ where: { organizationId: req.auth!.organizationId, email: { [Op.iLike]: parsed.data.email } } });
      if (existing) return res.status(409).json({ success: false, error: { code: "MEMBER_EMAIL_EXISTS", message: "Já existe um membro com este email nesta organização." } });
    }
    const member = await OrganizationParticipant.create({
      id: randomUUID(), organizationId: req.auth!.organizationId, membershipId: null,
      fullName: parsed.data.fullName, email: parsed.data.email ?? null, phone: parsed.data.phone ?? null,
      status: "ACTIVE", joinedAt: parsed.data.joinedAt ? new Date(parsed.data.joinedAt) : new Date()
    });
    return res.status(201).json({ success: true, data: member });
  } catch {
    return res.status(500).json({ success: false, error: { code: "MEMBER_CREATE_FAILED", message: "Não foi possível registar o membro." } });
  }
});

membersRouter.get("/:id", requirePermission("members.read"), async (req, res) => {
  try {
    const member = await OrganizationParticipant.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId }, attributes: publicFields });
    if (!member) return res.status(404).json({ success: false, error: { code: "MEMBER_NOT_FOUND", message: "Membro não encontrado." } });
    return res.json({ success: true, data: member });
  } catch {
    return res.status(500).json({ success: false, error: { code: "MEMBER_READ_FAILED", message: "Não foi possível consultar o membro." } });
  }
});

membersRouter.patch("/:id", requirePermission("members.manage"), async (req, res) => {
  const parsed = updateParticipantSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados de actualização inválidos.", details: parsed.error.flatten() } });
  try {
    const member = await OrganizationParticipant.findOne({ where: { id: req.params.id, organizationId: req.auth!.organizationId } });
    if (!member) return res.status(404).json({ success: false, error: { code: "MEMBER_NOT_FOUND", message: "Membro não encontrado." } });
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
