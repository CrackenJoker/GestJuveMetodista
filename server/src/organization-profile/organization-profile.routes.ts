import { Router } from "express";
import { randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";
import { z } from "zod";
import { authenticate, requirePermission, requireRole } from "../auth/auth.middleware";
import { sequelize } from "../config/database";

export const organizationProfileRouter = Router();
organizationProfileRouter.use(authenticate);

const profileSchema = z.object({
  theme: z.string().trim().max(500).nullable().optional(),
  scriptureReference: z.string().trim().max(180).nullable().optional(),
  vision: z.string().trim().max(5000).nullable().optional(),
  generalObjective: z.string().trim().max(5000).nullable().optional(),
  specificObjectives: z.array(z.string().trim().min(1).max(1000)).max(30).optional(),
  goals: z.array(z.string().trim().min(1).max(1000)).max(30).optional(),
  geographicDistribution: z.array(z.object({ area: z.string().trim().min(1).max(180), youthCount: z.number().int().min(0).nullable().optional() })).max(100).optional(),
  socialProfile: z.string().trim().max(5000).nullable().optional(),
  estimatedYouthCount: z.number().int().min(0).nullable().optional(),
  assemblyName: z.string().trim().max(180).nullable().optional()
});

type ProfileRow = Record<string, unknown>;
organizationProfileRouter.get("/", requirePermission("organization.read"), requireRole("ADMIN", "DIRECTOR", "VICE_DIRECTOR", "SECRETARY"), async (req, res) => {
  try {
    const rows = await sequelize.query<ProfileRow>(
      "SELECT theme, scripture_reference AS \"scriptureReference\", vision, general_objective AS \"generalObjective\", specific_objectives AS \"specificObjectives\", goals, geographic_distribution AS \"geographicDistribution\", social_profile AS \"socialProfile\", estimated_youth_count AS \"estimatedYouthCount\", assembly_name AS \"assemblyName\", updated_at AS \"updatedAt\" FROM organization_report_profiles WHERE organization_id = :organizationId",
      { replacements: { organizationId: req.auth!.organizationId }, type: QueryTypes.SELECT }
    );
    return res.json({ success: true, data: rows[0] ?? null });
  } catch {
    return res.status(500).json({ success: false, error: { code: "ORGANIZATION_PROFILE_READ_FAILED", message: "Não foi possível carregar o perfil institucional." } });
  }
});

organizationProfileRouter.put("/", requirePermission("organization.manage"), requireRole("DIRECTOR", "VICE_DIRECTOR"), async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Verifique os dados do perfil institucional.", details: parsed.error.flatten() } });
  const value = parsed.data;
  try {
    await sequelize.query(`
      INSERT INTO organization_report_profiles
        (id, organization_id, theme, scripture_reference, vision, general_objective, specific_objectives, goals, geographic_distribution, social_profile, estimated_youth_count, assembly_name, updated_by)
      VALUES
        (:id, :organizationId, :theme, :scriptureReference, :vision, :generalObjective, CAST(:specificObjectives AS jsonb), CAST(:goals AS jsonb), CAST(:geographicDistribution AS jsonb), :socialProfile, :estimatedYouthCount, :assemblyName, :updatedBy)
      ON CONFLICT (organization_id) DO UPDATE SET
        theme = EXCLUDED.theme, scripture_reference = EXCLUDED.scripture_reference, vision = EXCLUDED.vision,
        general_objective = EXCLUDED.general_objective, specific_objectives = EXCLUDED.specific_objectives,
        goals = EXCLUDED.goals, geographic_distribution = EXCLUDED.geographic_distribution,
        social_profile = EXCLUDED.social_profile, estimated_youth_count = EXCLUDED.estimated_youth_count,
        assembly_name = EXCLUDED.assembly_name, updated_by = EXCLUDED.updated_by, updated_at = NOW()
    `, { replacements: {
      id: randomUUID(), organizationId: req.auth!.organizationId, theme: value.theme ?? null,
      scriptureReference: value.scriptureReference ?? null, vision: value.vision ?? null,
      generalObjective: value.generalObjective ?? null, specificObjectives: JSON.stringify(value.specificObjectives ?? []),
      goals: JSON.stringify(value.goals ?? []), geographicDistribution: JSON.stringify(value.geographicDistribution ?? []),
      socialProfile: value.socialProfile ?? null, estimatedYouthCount: value.estimatedYouthCount ?? null,
      assemblyName: value.assemblyName ?? null, updatedBy: req.auth!.userId
    } });
    return res.json({ success: true, data: { saved: true } });
  } catch {
    return res.status(500).json({ success: false, error: { code: "ORGANIZATION_PROFILE_SAVE_FAILED", message: "Não foi possível guardar o perfil institucional." } });
  }
});
