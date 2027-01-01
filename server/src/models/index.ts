import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/database";

export class User extends Model {
  declare id: string; declare fullName: string; declare email: string; declare passwordHash: string;
  declare status: string; declare mustChangePassword: boolean; declare emailVerifiedAt: Date | null; declare lastLoginAt: Date | null;
}
User.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  fullName: { type: DataTypes.STRING(160), allowNull: false, field: "full_name" },
  email: { type: DataTypes.STRING(254), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.STRING(255), allowNull: false, field: "password_hash" },
  status: { type: DataTypes.STRING(20), allowNull: false },
  mustChangePassword: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "must_change_password" },
  emailVerifiedAt: { type: DataTypes.DATE, allowNull: true, field: "email_verified_at" },
  lastLoginAt: { type: DataTypes.DATE, allowNull: true, field: "last_login_at" }
}, { sequelize, tableName: "users", underscored: true, timestamps: true });

export class Organization extends Model {
  declare id: string; declare name: string; declare slug: string; declare description: string | null; declare status: string; declare timezone: string;
}
Organization.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.STRING(160), allowNull: false },
  slug: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  description: { type: DataTypes.TEXT, allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false },
  timezone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "Africa/Luanda" }
}, { sequelize, tableName: "organizations", underscored: true, timestamps: true });

export class Membership extends Model {
  declare id: string; declare organizationId: string; declare userId: string; declare status: string; declare joinedAt: Date;
}
Membership.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
  status: { type: DataTypes.STRING(20), allowNull: false },
  joinedAt: { type: DataTypes.DATE, allowNull: false, field: "joined_at", defaultValue: DataTypes.NOW }
}, { sequelize, tableName: "organization_memberships", underscored: true, timestamps: true });

export class OrganizationParticipant extends Model {
  declare id: string;
  declare organizationId: string;
  declare membershipId: string | null;
  declare fullName: string;
  declare email: string | null;
  declare phone: string | null;
  declare status: string;
  declare joinedAt: Date;
  declare birthDate: string | null; declare gender: string | null; declare address: string | null; declare locality: string | null;
  declare membershipCategory: string; declare membershipState: string; declare educationLevel: string | null;
  declare schoolClass: string | null; declare employmentStatus: string | null; declare profession: string | null;
  declare membershipNumber: string | null; declare notes: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}
OrganizationParticipant.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  membershipId: { type: DataTypes.UUID, allowNull: true, field: "membership_id" },
  fullName: { type: DataTypes.STRING(160), allowNull: false, field: "full_name" },
  email: { type: DataTypes.STRING(254), allowNull: true },
  phone: { type: DataTypes.STRING(40), allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
  joinedAt: { type: DataTypes.DATE, allowNull: false, field: "joined_at", defaultValue: DataTypes.NOW },
  birthDate: { type: DataTypes.DATEONLY, allowNull: true, field: "birth_date" },
  gender: { type: DataTypes.STRING(20), allowNull: true },
  address: { type: DataTypes.STRING(240), allowNull: true },
  locality: { type: DataTypes.STRING(120), allowNull: true },
  membershipCategory: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "EFFECTIVE", field: "membership_category" },
  membershipState: { type: DataTypes.STRING(30), allowNull: false, defaultValue: "ACTIVE", field: "membership_state" },
  educationLevel: { type: DataTypes.STRING(80), allowNull: true, field: "education_level" },
  schoolClass: { type: DataTypes.STRING(100), allowNull: true, field: "school_class" },
  employmentStatus: { type: DataTypes.STRING(30), allowNull: true, field: "employment_status" },
  profession: { type: DataTypes.STRING(120), allowNull: true },
  membershipNumber: { type: DataTypes.STRING(40), allowNull: true, field: "membership_number" },
  notes: { type: DataTypes.TEXT, allowNull: true }
}, { sequelize, tableName: "organization_participants", underscored: true, timestamps: true });


export class Committee extends Model {
  declare id: string; declare organizationId: string; declare name: string; declare description: string | null;
  declare status: string; declare committeeTypeCode: string | null; declare createdBy: string; declare createdAt: Date; declare updatedAt: Date;
}
Committee.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  name: { type: DataTypes.STRING(140), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
  committeeTypeCode: { type: DataTypes.STRING(50), allowNull: true, field: "committee_type_code" },
  createdBy: { type: DataTypes.UUID, allowNull: false, field: "created_by" }
}, { sequelize, tableName: "committees", underscored: true, timestamps: true });

export class CommitteeMember extends Model {
  declare id: string; declare organizationId: string; declare committeeId: string; declare participantId: string;
  declare functionTitle: string | null; declare isLeader: boolean; declare status: string; declare joinedAt: Date;
  declare leftAt: Date | null; declare createdAt: Date; declare updatedAt: Date;
}
CommitteeMember.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  committeeId: { type: DataTypes.UUID, allowNull: false, field: "committee_id" },
  participantId: { type: DataTypes.UUID, allowNull: false, field: "participant_id" },
  functionTitle: { type: DataTypes.STRING(100), allowNull: true, field: "function_title" },
  isLeader: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_leader" },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
  joinedAt: { type: DataTypes.DATE, allowNull: false, field: "joined_at", defaultValue: DataTypes.NOW },
  leftAt: { type: DataTypes.DATE, allowNull: true, field: "left_at" }
}, { sequelize, tableName: "committee_members", underscored: true, timestamps: true });

export class Role extends Model {
  declare id: string; declare code: string; declare name: string; declare description: string | null;
}
Role.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true }
}, { sequelize, tableName: "roles", underscored: true, timestamps: true });

export class Permission extends Model {
  declare id: string; declare code: string; declare description: string | null;
}
Permission.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  code: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  description: { type: DataTypes.TEXT, allowNull: true }
}, { sequelize, tableName: "permissions", underscored: true, timestamps: true });

export class RolePermission extends Model {
  declare id: string; declare roleId: string; declare permissionId: string;
}
RolePermission.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" },
  permissionId: { type: DataTypes.UUID, allowNull: false, field: "permission_id" }
}, { sequelize, tableName: "role_permissions", underscored: true, timestamps: true });

export class UserRole extends Model {
  declare id: string; declare organizationId: string; declare membershipId: string;
  declare roleId: string; declare isDirector: boolean; declare isActive: boolean; declare assignedBy: string | null; declare assignedAt: Date; declare revokedAt: Date | null;
}
UserRole.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  membershipId: { type: DataTypes.UUID, allowNull: false, field: "membership_id" },
  roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" },
  isDirector: { type: DataTypes.BOOLEAN, allowNull: false, field: "is_director" },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, field: "is_active" },
  assignedBy: { type: DataTypes.UUID, allowNull: true, field: "assigned_by" },
  assignedAt: { type: DataTypes.DATE, allowNull: false, field: "assigned_at", defaultValue: DataTypes.NOW },
  revokedAt: { type: DataTypes.DATE, allowNull: true, field: "revoked_at" }
}, { sequelize, tableName: "user_roles", underscored: true, timestamps: true });



export class Project extends Model {
  declare id: string; declare organizationId: string; declare name: string; declare description: string | null;
  declare objectives: string | null; declare status: string; declare startDate: string | null; declare endDate: string | null;
  declare createdBy: string; declare createdAt: Date; declare updatedAt: Date;
}
Project.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  name: { type: DataTypes.STRING(160), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  objectives: { type: DataTypes.TEXT, allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "PLANNED" },
  startDate: { type: DataTypes.DATEONLY, allowNull: true, field: "start_date" },
  endDate: { type: DataTypes.DATEONLY, allowNull: true, field: "end_date" },
  createdBy: { type: DataTypes.UUID, allowNull: false, field: "created_by" }
}, { sequelize, tableName: "projects", underscored: true, timestamps: true });

export class ProjectMember extends Model {
  declare id: string; declare organizationId: string; declare projectId: string; declare participantId: string;
  declare assignmentRole: string; declare status: string; declare joinedAt: Date; declare leftAt: Date | null;
  declare createdAt: Date; declare updatedAt: Date;
}
ProjectMember.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  projectId: { type: DataTypes.UUID, allowNull: false, field: "project_id" },
  participantId: { type: DataTypes.UUID, allowNull: false, field: "participant_id" },
  assignmentRole: { type: DataTypes.STRING(20), allowNull: false, field: "assignment_role" },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
  joinedAt: { type: DataTypes.DATE, allowNull: false, field: "joined_at", defaultValue: DataTypes.NOW },
  leftAt: { type: DataTypes.DATE, allowNull: true, field: "left_at" }
}, { sequelize, tableName: "project_members", underscored: true, timestamps: true });

export class ExecutiveAppointment extends Model {
  declare id: string; declare organizationId: string; declare participantId: string;
  declare positionCode: string; declare positionTitle: string; declare startDate: string;
  declare endDate: string | null; declare status: string; declare appointedBy: string;
  declare endedAt: Date | null; declare createdAt: Date; declare updatedAt: Date;
}
ExecutiveAppointment.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  participantId: { type: DataTypes.UUID, allowNull: false, field: "participant_id" },
  positionCode: { type: DataTypes.STRING(40), allowNull: false, field: "position_code" },
  positionTitle: { type: DataTypes.STRING(120), allowNull: false, field: "position_title" },
  startDate: { type: DataTypes.DATEONLY, allowNull: false, field: "start_date" },
  endDate: { type: DataTypes.DATEONLY, allowNull: true, field: "end_date" },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "ACTIVE" },
  appointedBy: { type: DataTypes.UUID, allowNull: false, field: "appointed_by" },
  endedAt: { type: DataTypes.DATE, allowNull: true, field: "ended_at" }
}, { sequelize, tableName: "executive_appointments", underscored: true, timestamps: true });

export class OrganizationSettings extends Model {
  declare id: string; declare organizationId: string; declare weekStartsOn: number; declare weekEndsOn: number;
  declare timezone: string; declare submissionDeadlineDay: number | null; declare submissionDeadlineTime: string | null;
  declare createdAt: Date; declare updatedAt: Date;
}
OrganizationSettings.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, unique: true, field: "organization_id" },
  weekStartsOn: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 1, field: "week_starts_on" },
  weekEndsOn: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0, field: "week_ends_on" },
  timezone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "Africa/Luanda" },
  submissionDeadlineDay: { type: DataTypes.SMALLINT, allowNull: true, field: "submission_deadline_day" },
  submissionDeadlineTime: { type: DataTypes.TIME, allowNull: true, field: "submission_deadline_time" }
}, { sequelize, tableName: "organization_settings", underscored: true, timestamps: true });

export class RefreshToken extends Model {
  declare id: string; declare userId: string; declare tokenHash: string; declare expiresAt: Date;
  declare revokedAt: Date | null; declare replacedByTokenId: string | null;
}
RefreshToken.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
  tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true, field: "token_hash" },
  expiresAt: { type: DataTypes.DATE, allowNull: false, field: "expires_at" },
  revokedAt: { type: DataTypes.DATE, allowNull: true, field: "revoked_at" },
  replacedByTokenId: { type: DataTypes.UUID, allowNull: true, field: "replaced_by_token_id" }
}, { sequelize, tableName: "refresh_tokens", underscored: true, timestamps: true });


export class WeeklyUpdate extends Model {
  declare id: string; declare organizationId: string; declare sourceType: string; declare sourceId: string;
  declare periodStart: string; declare periodEnd: string; declare activities: string; declare results: string;
  declare difficulties: string | null; declare nextSteps: string | null; declare status: string;
  declare submittedAt: Date | null; declare submittedBy: string | null; declare reviewedAt: Date | null;
  declare reviewedBy: string | null; declare reviewComment: string | null; declare submittedSnapshot: object | null;
  declare isLate: boolean; declare createdBy: string; declare createdAt: Date; declare updatedAt: Date;
}
WeeklyUpdate.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  sourceType: { type: DataTypes.STRING(20), allowNull: false, field: "source_type" },
  sourceId: { type: DataTypes.UUID, allowNull: false, field: "source_id" },
  periodStart: { type: DataTypes.DATEONLY, allowNull: false, field: "period_start" },
  periodEnd: { type: DataTypes.DATEONLY, allowNull: false, field: "period_end" },
  activities: { type: DataTypes.TEXT, allowNull: false }, results: { type: DataTypes.TEXT, allowNull: false },
  difficulties: { type: DataTypes.TEXT, allowNull: true }, nextSteps: { type: DataTypes.TEXT, allowNull: true, field: "next_steps" },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "DRAFT" },
  submittedAt: { type: DataTypes.DATE, allowNull: true, field: "submitted_at" },
  submittedBy: { type: DataTypes.UUID, allowNull: true, field: "submitted_by" },
  reviewedAt: { type: DataTypes.DATE, allowNull: true, field: "reviewed_at" },
  reviewedBy: { type: DataTypes.UUID, allowNull: true, field: "reviewed_by" },
  reviewComment: { type: DataTypes.TEXT, allowNull: true, field: "review_comment" },
  submittedSnapshot: { type: DataTypes.JSONB, allowNull: true, field: "submitted_snapshot" },
  isLate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_late" },
  createdBy: { type: DataTypes.UUID, allowNull: false, field: "created_by" }
}, { sequelize, tableName: "weekly_updates", underscored: true, timestamps: true });


export class ActivityCatalog extends Model {
  declare id: string; declare organizationId: string; declare committeeTypeCode: string; declare code: string;
  declare name: string; declare description: string | null; declare activityCategory: string; declare formSchema: object;
  declare isSystem: boolean; declare isActive: boolean; declare sortOrder: number; declare createdBy: string | null;
}
ActivityCatalog.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  committeeTypeCode: { type: DataTypes.STRING(50), allowNull: false, field: "committee_type_code" },
  code: { type: DataTypes.STRING(80), allowNull: false },
  name: { type: DataTypes.STRING(140), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  activityCategory: { type: DataTypes.STRING(30), allowNull: false, field: "activity_category" },
  formSchema: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} , field: "form_schema" },
  isSystem: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_system" },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
  sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: "sort_order" },
  createdBy: { type: DataTypes.UUID, allowNull: true, field: "created_by" }
}, { sequelize, tableName: "activity_catalog", underscored: true, timestamps: true });

export class WeeklyActivity extends Model {
  declare id: string; declare organizationId: string; declare weeklyUpdateId: string; declare catalogActivityId: string | null;
  declare activityTypeCode: string; declare activityTypeName: string; declare activityCategory: string; declare title: string;
  declare description: string | null; declare objective: string | null; declare plannedDate: string | null; declare actualDate: string | null;
  declare location: string | null; declare status: string; declare responsibleParticipantId: string | null; declare theme: string | null;
  declare speaker: string | null; declare presenters: object | null; declare outcomes: string | null; declare difficulties: string | null;
  declare nextSteps: string | null; declare statusReason: string | null; declare extraData: object; declare externalOrganizer: string | null;
  declare createdBy: string; declare createdAt: Date; declare updatedAt: Date;
}
WeeklyActivity.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  weeklyUpdateId: { type: DataTypes.UUID, allowNull: false, field: "weekly_update_id" },
  catalogActivityId: { type: DataTypes.UUID, allowNull: true, field: "catalog_activity_id" },
  activityTypeCode: { type: DataTypes.STRING(80), allowNull: false, field: "activity_type_code" },
  activityTypeName: { type: DataTypes.STRING(140), allowNull: false, field: "activity_type_name" },
  activityCategory: { type: DataTypes.STRING(30), allowNull: false, field: "activity_category" },
  title: { type: DataTypes.STRING(180), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true }, objective: { type: DataTypes.TEXT, allowNull: true },
  plannedDate: { type: DataTypes.DATEONLY, allowNull: true, field: "planned_date" },
  actualDate: { type: DataTypes.DATEONLY, allowNull: true, field: "actual_date" },
  location: { type: DataTypes.STRING(180), allowNull: true },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: "PLANNED" },
  responsibleParticipantId: { type: DataTypes.UUID, allowNull: true, field: "responsible_participant_id" },
  theme: { type: DataTypes.STRING(180), allowNull: true }, speaker: { type: DataTypes.STRING(180), allowNull: true },
  presenters: { type: DataTypes.JSONB, allowNull: true },
  outcomes: { type: DataTypes.TEXT, allowNull: true }, difficulties: { type: DataTypes.TEXT, allowNull: true },
  nextSteps: { type: DataTypes.TEXT, allowNull: true, field: "next_steps" },
  statusReason: { type: DataTypes.TEXT, allowNull: true, field: "status_reason" },
  extraData: { type: DataTypes.JSONB, allowNull: false, defaultValue: {}, field: "extra_data" },
  externalOrganizer: { type: DataTypes.STRING(180), allowNull: true, field: "external_organizer" },
  createdBy: { type: DataTypes.UUID, allowNull: false, field: "created_by" }
}, { sequelize, tableName: "weekly_activities", underscored: true, timestamps: true });

export class WeeklyActivityCollaborator extends Model {
  declare id: string; declare organizationId: string; declare weeklyActivityId: string;
  declare committeeId: string | null; declare projectId: string | null; declare collaborationRole: string | null;
}
WeeklyActivityCollaborator.init({
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
  weeklyActivityId: { type: DataTypes.UUID, allowNull: false, field: "weekly_activity_id" },
  committeeId: { type: DataTypes.UUID, allowNull: true, field: "committee_id" },
  projectId: { type: DataTypes.UUID, allowNull: true, field: "project_id" },
  collaborationRole: { type: DataTypes.STRING(100), allowNull: true, field: "collaboration_role" }
}, { sequelize, tableName: "weekly_activity_collaborators", underscored: true, timestamps: false });

export function registerModelAssociations(): void {
  if (User.associations.memberships) return;
  User.hasMany(Membership, { foreignKey: "userId", as: "memberships" });
  Membership.belongsTo(User, { foreignKey: "userId", as: "user" });
  Organization.hasMany(Membership, { foreignKey: "organizationId", as: "memberships" });
  Membership.belongsTo(Organization, { foreignKey: "organizationId", as: "organization" });
  Organization.hasMany(OrganizationParticipant, { foreignKey: "organizationId", as: "participants" });
  Organization.hasMany(Committee, { foreignKey: "organizationId", as: "committees" });
  Organization.hasMany(Project, { foreignKey: "organizationId", as: "projects" });
  Project.belongsTo(Organization, { foreignKey: "organizationId", as: "organization" });
  Project.hasMany(ProjectMember, { foreignKey: "projectId", as: "members" });
  ProjectMember.belongsTo(Project, { foreignKey: "projectId", as: "project" });
  OrganizationParticipant.hasMany(ProjectMember, { foreignKey: "participantId", as: "projectAssignments" });
  ProjectMember.belongsTo(OrganizationParticipant, { foreignKey: "participantId", as: "participant" });
  Organization.hasMany(ExecutiveAppointment, { foreignKey: "organizationId", as: "executiveAppointments" });
  ExecutiveAppointment.belongsTo(Organization, { foreignKey: "organizationId", as: "organization" });
  OrganizationParticipant.hasMany(ExecutiveAppointment, { foreignKey: "participantId", as: "executiveAppointments" });
  ExecutiveAppointment.belongsTo(OrganizationParticipant, { foreignKey: "participantId", as: "participant" });
  Committee.belongsTo(Organization, { foreignKey: "organizationId", as: "organization" });
  WeeklyUpdate.hasMany(WeeklyActivity, { foreignKey: "weeklyUpdateId", as: "activityItems" });
  WeeklyActivity.belongsTo(WeeklyUpdate, { foreignKey: "weeklyUpdateId", as: "weeklyUpdate" });
  ActivityCatalog.hasMany(WeeklyActivity, { foreignKey: "catalogActivityId", as: "activities" });
  WeeklyActivity.belongsTo(ActivityCatalog, { foreignKey: "catalogActivityId", as: "catalogActivity" });
  WeeklyActivity.hasMany(WeeklyActivityCollaborator, { foreignKey: "weeklyActivityId", as: "collaborators" });
  WeeklyActivityCollaborator.belongsTo(WeeklyActivity, { foreignKey: "weeklyActivityId", as: "activity" });
  Committee.hasMany(CommitteeMember, { foreignKey: "committeeId", as: "members" });
  CommitteeMember.belongsTo(Committee, { foreignKey: "committeeId", as: "committee" });
  OrganizationParticipant.hasMany(CommitteeMember, { foreignKey: "participantId", as: "committeeAssignments" });
  CommitteeMember.belongsTo(OrganizationParticipant, { foreignKey: "participantId", as: "participant" });
  OrganizationParticipant.belongsTo(Organization, { foreignKey: "organizationId", as: "organization" });
  OrganizationParticipant.belongsTo(Membership, { foreignKey: "membershipId", as: "membership" });
  Membership.hasOne(OrganizationParticipant, { foreignKey: "membershipId", as: "participant" });
  Membership.hasMany(UserRole, { foreignKey: "membershipId", as: "assignedRoles" });
  UserRole.belongsTo(Membership, { foreignKey: "membershipId", as: "membership" });
  Role.hasMany(UserRole, { foreignKey: "roleId", as: "assignments" });
  UserRole.belongsTo(Role, { foreignKey: "roleId", as: "role" });
  Role.belongsToMany(Permission, { through: RolePermission, foreignKey: "roleId", otherKey: "permissionId", as: "permissions" });
  Permission.belongsToMany(Role, { through: RolePermission, foreignKey: "permissionId", otherKey: "roleId", as: "roles" });
  Role.hasMany(RolePermission, { foreignKey: "roleId", as: "permissionAssignments" });
  RolePermission.belongsTo(Role, { foreignKey: "roleId", as: "role" });
  Permission.hasMany(RolePermission, { foreignKey: "permissionId", as: "roleAssignments" });
  RolePermission.belongsTo(Permission, { foreignKey: "permissionId", as: "permission" });
  User.hasMany(RefreshToken, { foreignKey: "userId", as: "refreshTokens" });
  RefreshToken.belongsTo(User, { foreignKey: "userId", as: "user" });
}
