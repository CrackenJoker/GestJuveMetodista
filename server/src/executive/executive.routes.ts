import { Router } from "express";
import { QueryTypes } from "sequelize";
import { randomUUID } from "node:crypto";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { ExecutiveAppointment, OrganizationParticipant, Role, UserRole } from "../models";
import { sequelize } from "../config/database";
import { isEligibleYouthBirthDate, youthAgeValidationMessage } from "../shared/youth-age";
import { createExecutiveAppointmentSchema } from "./executive.schemas";

export const executiveRouter = Router();
executiveRouter.use(authenticate);

const roleTitles: Record<string, string> = {
  VICE_DIRECTOR: "Vice-Director",
  SECRETARY: "Secretário",
  TREASURER: "Tesoureiro"
};

executiveRouter.get("/", requirePermission("executive.read"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  try {
    const [appointments, directors] = await Promise.all([
      ExecutiveAppointment.findAll({
        where: { organizationId: req.auth!.organizationId },
        order: [["status", "ASC"], ["startDate", "DESC"], ["createdAt", "DESC"]],
        include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "phone", "membershipId"] }]
      }),
      sequelize.query<{ fullName: string; email: string }>(
        `SELECT u.full_name AS "fullName", u.email
         FROM user_roles ur
         INNER JOIN roles r ON r.id = ur.role_id
         INNER JOIN organization_memberships m ON m.id = ur.membership_id
         INNER JOIN users u ON u.id = m.user_id
         WHERE ur.organization_id = :organizationId AND ur.is_director = TRUE AND ur.is_active = TRUE
         LIMIT 1`,
        { replacements: { organizationId: req.auth!.organizationId }, type: QueryTypes.SELECT }
      )
    ]);
    return res.json({ success: true, data: { director: directors[0] ?? null, appointments } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "EXECUTIVE_LIST_FAILED", message: "Não foi possível carregar o Executivo." } });
  }
});

executiveRouter.post("/", requirePermission("executive.manage"), requireRole("DIRECTOR"), async (req, res) => {
  const parsed = createExecutiveAppointmentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Dados da nomeação inválidos.", details: parsed.error.flatten() } });
  try {
    const participant = await OrganizationParticipant.findOne({
      where: { id: parsed.data.participantId, organizationId: req.auth!.organizationId, status: "ACTIVE" }
    });
    if (!participant) return res.status(404).json({ success: false, error: { code: "PARTICIPANT_NOT_FOUND", message: "Membro activo não encontrado nesta organização." } });
    if (!participant.birthDate || !isEligibleYouthBirthDate(String(participant.birthDate))) return res.status(422).json({ success: false, error: { code: "YOUTH_AGE_OUT_OF_RANGE", message: youthAgeValidationMessage } });
    const existing = await ExecutiveAppointment.findOne({
      where: { organizationId: req.auth!.organizationId, participantId: participant.id, status: "ACTIVE" }
    });
    if (existing) return res.status(409).json({ success: false, error: { code: "EXECUTIVE_MEMBER_EXISTS", message: "Esta pessoa já ocupa um cargo activo no Executivo." } });

    const positionTitle = parsed.data.positionCode === "EXECUTIVE_MEMBER"
      ? parsed.data.positionTitle!
      : roleTitles[parsed.data.positionCode];

    const appointment = await sequelize.transaction(async transaction => {
      const created = await ExecutiveAppointment.create({
        id: randomUUID(),
        organizationId: req.auth!.organizationId,
        participantId: participant.id,
        positionCode: parsed.data.positionCode,
        positionTitle,
        startDate: parsed.data.startDate ?? new Date().toISOString().slice(0, 10),
        endDate: parsed.data.endDate ?? null,
        status: "ACTIVE",
        appointedBy: req.auth!.userId,
        endedAt: null
      }, { transaction });

      if (participant.membershipId && parsed.data.positionCode !== "EXECUTIVE_MEMBER") {
        const role = await Role.findOne({ where: { code: parsed.data.positionCode }, transaction });
        if (!role) throw new Error("Perfil de acesso não encontrado.");
        const [userRole] = await UserRole.findOrCreate({
          where: { membershipId: participant.membershipId, roleId: role.id },
          defaults: {
            id: randomUUID(), organizationId: req.auth!.organizationId,
            membershipId: participant.membershipId, roleId: role.id,
            isDirector: false, isActive: true, assignedBy: req.auth!.userId,
            assignedAt: new Date(), revokedAt: null
          },
          transaction
        });
        if (!userRole.isActive) await userRole.update({ isActive: true, assignedBy: req.auth!.userId, assignedAt: new Date(), revokedAt: null }, { transaction });
      }
      return created;
    });
    const result = await ExecutiveAppointment.findByPk(appointment.id, {
      include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "fullName", "email", "phone", "membershipId"] }]
    });
    return res.status(201).json({ success: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("uq_executive_single_active_position") || message.includes("uq_executive_active_participant")) {
      return res.status(409).json({ success: false, error: { code: "EXECUTIVE_POSITION_OCCUPIED", message: "Este cargo já está ocupado ou o membro já integra o Executivo." } });
    }
    return res.status(500).json({ success: false, error: { code: "EXECUTIVE_APPOINTMENT_FAILED", message: "Não foi possível nomear o membro." } });
  }
});

executiveRouter.post("/:id/end", requirePermission("executive.manage"), requireRole("DIRECTOR"), async (req, res) => {
  try {
    const appointment = await ExecutiveAppointment.findOne({
      where: { id: req.params.id, organizationId: req.auth!.organizationId, status: "ACTIVE" },
      include: [{ model: OrganizationParticipant, as: "participant", attributes: ["id", "membershipId"] }]
    });
    if (!appointment) return res.status(404).json({ success: false, error: { code: "EXECUTIVE_APPOINTMENT_NOT_FOUND", message: "Nomeação activa não encontrada." } });
    const participant = appointment.get("participant") as OrganizationParticipant;
    await sequelize.transaction(async transaction => {
      await appointment.update({ status: "ENDED", endedAt: new Date(), endDate: appointment.endDate ?? new Date().toISOString().slice(0, 10) }, { transaction });
      if (participant.membershipId && appointment.positionCode !== "EXECUTIVE_MEMBER") {
        const role = await Role.findOne({ where: { code: appointment.positionCode }, transaction });
        if (role) await UserRole.update(
          { isActive: false, revokedAt: new Date() },
          { where: { membershipId: participant.membershipId, organizationId: req.auth!.organizationId, roleId: role.id, isDirector: false, isActive: true }, transaction }
        );
      }
    });
    return res.json({ success: true, data: { id: appointment.id, status: "ENDED" } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "EXECUTIVE_APPOINTMENT_END_FAILED", message: "Não foi possível terminar a nomeação." } });
  }
});
