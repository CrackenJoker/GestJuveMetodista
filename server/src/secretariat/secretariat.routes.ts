import { Router } from "express";
import { Op } from "sequelize";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authenticate, requireRole } from "../auth/auth.middleware";
import { OrganizationParticipant } from "../models";
import { sequelize } from "../config/database";
import { isEligibleYouthBirthDate, youthAgeValidationMessage, ageOnDate } from "../shared/youth-age";

export const secretariatRouter = Router();
secretariatRouter.use(authenticate);
const canRead = requireRole("DIRECTOR", "SECRETARY");
const canWrite = requireRole("DIRECTOR", "SECRETARY");

const nullableText = (max: number) => z.union([z.string().trim().max(max), z.literal("")]).optional().transform(v => v === undefined ? undefined : v || null);
const memberSchema = z.object({
  fullName: z.string().trim().min(3).max(160),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional().transform(v => v ? v.toLowerCase() : null),
  phone: nullableText(40), birthDate: z.string().date(),
  gender: z.enum(["MALE","FEMALE","OTHER","NOT_INFORMED"]).optional().nullable(),
  address: nullableText(240), locality: nullableText(120),
  membershipCategory: z.enum(["CATECHUMEN","EFFECTIVE","APPROVED"]).default("EFFECTIVE"),
  membershipState: z.enum(["ACTIVE","INACTIVE","TRANSFERRED","DECEASED"]).default("ACTIVE"),
  educationLevel: nullableText(80), schoolClass: nullableText(100),
  employmentStatus: z.union([z.enum(["STUDENT","EMPLOYED","SELF_EMPLOYED","UNEMPLOYED","OTHER"]),z.literal("")]).optional().transform(v=>v||null),
  profession: nullableText(120), membershipNumber: nullableText(40), notes: nullableText(3000),
  joinedAt: z.union([z.string().datetime(), z.string().date()]).optional()
});
const minuteSchema = z.object({
  title: z.string().trim().min(4).max(180),
  meetingType: z.enum(["EXECUTIVE","GENERAL_ASSEMBLY","COMMITTEE","PROJECT","OTHER"]).default("EXECUTIVE"),
  meetingDate: z.string().date(),
  location: nullableText(180), participants: nullableText(5000), agenda: nullableText(5000),
  deliberations: z.string().trim().min(5).max(20000), decisions: nullableText(10000),
  secretaryName: nullableText(160), status: z.enum(["DRAFT","APPROVED"]).default("DRAFT")
});
const safeFields = ["id","fullName","email","phone","status","membershipId","joinedAt","birthDate","gender","address","locality","membershipCategory","membershipState","educationLevel","schoolClass","employmentStatus","profession","membershipNumber","notes","createdAt","updatedAt"];

secretariatRouter.get("/stats", canRead, async (req,res) => {
  try {
    const rows = await OrganizationParticipant.findAll({ where:{organizationId:req.auth!.organizationId}, attributes:["id","status","birthDate","gender","locality","membershipCategory","membershipState","educationLevel","schoolClass","employmentStatus"] });
    const active = rows.filter(r => r.get("status")==="ACTIVE" && r.get("membershipState")==="ACTIVE");
    const ageGroups: Record<string,number> = {"12–14":0,"15–17":0,"18–21":0,"22–25":0,"Fora da faixa":0,"Sem data":0};
    const group = (field:string) => rows.reduce((acc:any,r)=>{ const k=String(r.get(field)||"Não informado"); acc[k]=(acc[k]||0)+1; return acc; },{});
    let eligibleYouth = 0;
    let activeYouth = 0;
    let outsideAgeRange = 0;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    for (const r of rows) {
      const d = r.get("birthDate") as string | null;
      if (!d) { ageGroups["Sem data"]++; continue; }
      const age = ageOnDate(d, today);
      if (age >= 12 && age <= 25) {
        eligibleYouth++;
        if (r.get("status") === "ACTIVE" && r.get("membershipState") === "ACTIVE") activeYouth++;
      } else outsideAgeRange++;
      const k = age < 12 || age > 25 ? "Fora da faixa" : age <= 14 ? "12–14" : age <= 17 ? "15–17" : age <= 21 ? "18–21" : "22–25";
      ageGroups[k]++;
    }
    return res.json({success:true,data:{
      total:rows.length, eligibleYouth, activeYouth, outsideAgeRange, active:active.length, inactive:rows.length-active.length,
      categories:group("membershipCategory"), states:group("membershipState"), ageGroups,
      gender:group("gender"), localities:group("locality"), education:group("educationLevel"),
      employment:group("employmentStatus"), generatedAt:new Date().toISOString()
    }});
  } catch { return res.status(500).json({success:false,error:{code:"SECRETARIAT_STATS_FAILED",message:"Não foi possível calcular as estatísticas."}}); }
});

secretariatRouter.get("/members", canRead, async (req,res) => {
  const page=Math.max(1,Number(req.query.page)||1), pageSize=Math.min(100,Math.max(1,Number(req.query.pageSize)||20));
  const q=String(req.query.q||"").trim();
  const where:any={organizationId:req.auth!.organizationId};
  if(req.query.category && req.query.category!=="ALL") where.membershipCategory=req.query.category;
  if(req.query.state && req.query.state!=="ALL") where.membershipState=req.query.state;
  if(q) where[Op.or]=[{fullName:{[Op.iLike]:`%${q}%`}},{membershipNumber:{[Op.iLike]:`%${q}%`}},{locality:{[Op.iLike]:`%${q}%`}}];
  try {
    const result=await OrganizationParticipant.findAndCountAll({where,attributes:safeFields,order:[["fullName","ASC"]],limit:pageSize,offset:(page-1)*pageSize});
    return res.json({success:true,data:{items:result.rows,pagination:{page,pageSize,totalItems:result.count,totalPages:Math.ceil(result.count/pageSize)}}});
  } catch { return res.status(500).json({success:false,error:{code:"SECRETARIAT_MEMBERS_FAILED",message:"Não foi possível carregar o rol de membros."}}); }
});

secretariatRouter.post("/members", canWrite, async (req,res) => {
  const parsed=memberSchema.safeParse(req.body);
  if(!parsed.success) {
    const birthDateError=parsed.error.issues.find(issue=>issue.path[0]==="birthDate");
    return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:birthDateError?.message??"Verifique os dados do membro.",details:parsed.error.flatten()}});
  }
  try {
    const data=parsed.data;
    if(!isEligibleYouthBirthDate(data.birthDate)) return res.status(422).json({success:false,error:{code:"YOUTH_AGE_OUT_OF_RANGE",message:youthAgeValidationMessage}});
    if(data.membershipNumber && await OrganizationParticipant.findOne({where:{organizationId:req.auth!.organizationId,membershipNumber:data.membershipNumber}}))
      return res.status(409).json({success:false,error:{code:"MEMBERSHIP_NUMBER_EXISTS",message:"Este número de membro já está atribuído."}});
    if(data.email && await OrganizationParticipant.findOne({where:{organizationId:req.auth!.organizationId,email:{[Op.iLike]:data.email}}}))
      return res.status(409).json({success:false,error:{code:"MEMBER_EMAIL_EXISTS",message:"Já existe um membro com este email nesta organização."}});
    const member=await sequelize.transaction(async transaction=>{
      const created=await OrganizationParticipant.create({...data,id:randomUUID(),organizationId:req.auth!.organizationId,membershipId:null,fullName:data.fullName,email:data.email??null,phone:data.phone??null,status:"ACTIVE",joinedAt:data.joinedAt?new Date(data.joinedAt):new Date()},{transaction});
      await sequelize.query("INSERT INTO secretariat_audit_logs (id,organization_id,participant_id,actor_user_id,action,changed_fields,created_at) VALUES (:id,:org,:participant,:actor,'CREATE',CAST(:fields AS jsonb),CURRENT_TIMESTAMP)",{replacements:{id:randomUUID(),org:req.auth!.organizationId,participant:created.id,actor:req.auth!.userId,fields:JSON.stringify(Object.keys(data))},transaction});
      return created;
    });
    return res.status(201).json({success:true,data:member});
  } catch { return res.status(500).json({success:false,error:{code:"SECRETARIAT_MEMBER_CREATE_FAILED",message:"Não foi possível registar o membro."}}); }
});

secretariatRouter.patch("/members/:id", canWrite, async (req,res) => {
  const parsed=memberSchema.partial().safeParse(req.body);
  if(!parsed.success || Object.keys(parsed.data||{}).length===0) return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Dados de actualização inválidos.",details:parsed.success?undefined:parsed.error.flatten()}});
  try {
    const member=await OrganizationParticipant.findOne({where:{id:req.params.id,organizationId:req.auth!.organizationId}});
    if(!member) return res.status(404).json({success:false,error:{code:"MEMBER_NOT_FOUND",message:"Membro não encontrado."}});
    const data=parsed.data as any;
    if(data.birthDate && data.birthDate !== String(member.birthDate ?? "").slice(0,10) && !isEligibleYouthBirthDate(data.birthDate)) return res.status(422).json({success:false,error:{code:"YOUTH_AGE_OUT_OF_RANGE",message:youthAgeValidationMessage}});
    if(data.membershipNumber && await OrganizationParticipant.findOne({where:{organizationId:req.auth!.organizationId,id:{[Op.ne]:member.id},membershipNumber:data.membershipNumber}}))
      return res.status(409).json({success:false,error:{code:"MEMBERSHIP_NUMBER_EXISTS",message:"Este número de membro já está atribuído."}});
    if(data.email && await OrganizationParticipant.findOne({where:{organizationId:req.auth!.organizationId,id:{[Op.ne]:member.id},email:{[Op.iLike]:data.email}}}))
      return res.status(409).json({success:false,error:{code:"MEMBER_EMAIL_EXISTS",message:"Já existe outro membro com este email nesta organização."}});
    await sequelize.transaction(async transaction=>{
      await member.update(data,{transaction});
      await sequelize.query("INSERT INTO secretariat_audit_logs (id,organization_id,participant_id,actor_user_id,action,changed_fields,created_at) VALUES (:id,:org,:participant,:actor,'UPDATE',CAST(:fields AS jsonb),CURRENT_TIMESTAMP)",{replacements:{id:randomUUID(),org:req.auth!.organizationId,participant:member.id,actor:req.auth!.userId,fields:JSON.stringify(Object.keys(data))},transaction});
    });
    return res.json({success:true,data:member});
  } catch { return res.status(500).json({success:false,error:{code:"SECRETARIAT_MEMBER_UPDATE_FAILED",message:"Não foi possível actualizar o membro."}}); }
});

secretariatRouter.get("/members/:id/history", canRead, async (req,res)=>{
  try {
    const member=await OrganizationParticipant.findOne({where:{id:req.params.id,organizationId:req.auth!.organizationId},attributes:["id"]});
    if(!member) return res.status(404).json({success:false,error:{code:"MEMBER_NOT_FOUND",message:"Membro não encontrado."}});
    const [rows]=await sequelize.query("SELECT id,action,changed_fields,created_at FROM secretariat_audit_logs WHERE organization_id=:org AND participant_id=:id ORDER BY created_at DESC LIMIT 100",{replacements:{org:req.auth!.organizationId,id:req.params.id}});
    return res.json({success:true,data:rows});
  } catch { return res.status(500).json({success:false,error:{code:"MEMBER_HISTORY_FAILED",message:"Não foi possível consultar o histórico."}}); }
});

secretariatRouter.get("/minutes", canRead, async (req,res)=>{
  try { const [rows]=await sequelize.query("SELECT id,title,meeting_type AS \"meetingType\",meeting_date AS \"meetingDate\",location,participants,agenda,deliberations,decisions,secretary_name AS \"secretaryName\",status,created_at AS \"createdAt\" FROM secretariat_minutes WHERE organization_id=:org ORDER BY meeting_date DESC",{replacements:{org:req.auth!.organizationId}});
    return res.json({success:true,data:rows});
  } catch { return res.status(500).json({success:false,error:{code:"MINUTES_LIST_FAILED",message:"Não foi possível carregar as actas."}}); }
});
secretariatRouter.post("/minutes", canWrite, async (req,res)=>{
  const parsed=minuteSchema.safeParse(req.body);
  if(!parsed.success) return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Verifique os dados da acta.",details:parsed.error.flatten()}});
  try {
    const d=parsed.data,id=randomUUID();
    await sequelize.query("INSERT INTO secretariat_minutes (id,organization_id,title,meeting_type,meeting_date,location,participants,agenda,deliberations,decisions,secretary_name,status,created_by,created_at,updated_at) VALUES (:id,:org,:title,:type,:date,:location,:participants,:agenda,:deliberations,:decisions,:secretary,:status,:actor,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",{replacements:{id,org:req.auth!.organizationId,title:d.title,type:d.meetingType,date:d.meetingDate,location:d.location??null,participants:d.participants??null,agenda:d.agenda??null,deliberations:d.deliberations,decisions:d.decisions??null,secretary:d.secretaryName??null,status:d.status,actor:req.auth!.userId}});
    return res.status(201).json({success:true,data:{id,...d}});
  } catch { return res.status(500).json({success:false,error:{code:"MINUTES_CREATE_FAILED",message:"Não foi possível guardar a acta."}}); }
});
secretariatRouter.patch("/minutes/:id", canWrite, async (req,res)=>{
  const parsed=minuteSchema.partial().safeParse(req.body);
  if(!parsed.success || !Object.keys(parsed.data||{}).length) return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Dados de acta inválidos."}});
  const map:any={title:"title",meetingType:"meeting_type",meetingDate:"meeting_date",location:"location",participants:"participants",agenda:"agenda",deliberations:"deliberations",decisions:"decisions",secretaryName:"secretary_name",status:"status"};
  const sets=Object.keys(parsed.data).map((key,i)=>` ${map[key]} = :v${i} `).join(",");
  const replacements:any={org:req.auth!.organizationId,id:req.params.id};
  Object.entries(parsed.data).forEach(([key,value],i)=>replacements["v"+i]=value);
  try {
    const [result]=await sequelize.query(`UPDATE secretariat_minutes SET ${sets},updated_at=CURRENT_TIMESTAMP WHERE id=:id AND organization_id=:org RETURNING id`,{replacements});
    if(!(result as any[]).length) return res.status(404).json({success:false,error:{code:"MINUTES_NOT_FOUND",message:"Acta não encontrada."}});
    return res.json({success:true,data:{id:req.params.id,...parsed.data}});
  } catch { return res.status(500).json({success:false,error:{code:"MINUTES_UPDATE_FAILED",message:"Não foi possível actualizar a acta."}}); }
});
