import { Router } from "express";
import { QueryTypes } from "sequelize";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authenticate, requireRole } from "../auth/auth.middleware";
import { sequelize } from "../config/database";

export const financeRouter=Router();
financeRouter.use(authenticate);
const canRead=requireRole("ADMIN","DIRECTOR","TREASURER");
const canManage=requireRole("TREASURER");
const treasurerOnly=requireRole("TREASURER");
const directorOnly=requireRole("DIRECTOR");
const accountSchema=z.object({name:z.string().trim().min(2).max(120),accountType:z.enum(["CASH","BANK","MOBILE"]),openingBalance:z.coerce.number().min(0).max(999999999999),description:z.string().max(500).optional().nullable()});
const budgetSchema=z.object({fiscalYear:z.coerce.number().int().min(2020).max(2100),title:z.string().trim().min(3).max(160),periodStart:z.string().date(),periodEnd:z.string().date(),notes:z.string().max(5000).optional().nullable(),lines:z.array(z.object({direction:z.enum(["INCOME","EXPENSE"]),category:z.string().trim().min(2).max(100),description:z.string().max(300).optional().nullable(),plannedAmount:z.coerce.number().min(0).max(999999999999)})).min(1).max(100)});
const transactionSchema=z.object({accountId:z.string().uuid(),budgetLineId:z.string().uuid().optional().nullable(),contributionId:z.string().uuid().optional().nullable(),participantId:z.string().uuid().optional().nullable(),direction:z.enum(["INCOME","EXPENSE"]),category:z.string().trim().min(2).max(100),description:z.string().trim().min(3).max(240),amount:z.coerce.number().positive().max(999999999999),transactionDate:z.string().date(),paymentMethod:z.enum(["CASH","BANK_TRANSFER","MOBILE_MONEY","CARD","OTHER"]),referenceNumber:z.string().max(100).optional().nullable(),counterparty:z.string().max(160).optional().nullable(),proofReference:z.string().max(500).optional().nullable(),notes:z.string().max(5000).optional().nullable()});
const contributionSchema=z.object({participantId:z.string().uuid().optional().nullable(),title:z.string().trim().min(3).max(160),contributionType:z.enum(["VOLUNTARY","QUOTA","OFFERING","SPECIAL","EVENT","OTHER"]),expectedAmount:z.coerce.number().positive().max(999999999999),dueDate:z.string().date().optional().nullable(),periodLabel:z.string().max(80).optional().nullable(),notes:z.string().max(3000).optional().nullable()});
type Row=Record<string,any>;
const statementSchema=z.object({periodStart:z.string().date(),periodEnd:z.string().date(),introduction:z.string().max(5000).optional().nullable(),constitution:z.string().max(5000).optional().nullable(),objectives:z.string().max(5000).optional().nullable(),workDeveloped:z.string().max(10000).optional().nullable(),participations:z.string().max(5000).optional().nullable(),difficulties:z.string().max(5000).optional().nullable(),perspectives:z.string().max(5000).optional().nullable(),financialState:z.enum(["VERY_WEAK","WEAK","SATISFACTORY","GOOD","VERY_GOOD","EXCELLENT"]).optional().nullable(),characterization:z.string().max(3000).optional().nullable(),conclusion:z.string().max(5000).optional().nullable()}).refine(v=>v.periodEnd>=v.periodStart,{path:["periodEnd"],message:"O fim do período deve ser posterior ao início."});

const select=async<T extends Row>(sql:string,replacements:Record<string,unknown>)=>sequelize.query<T>(sql,{replacements,type:QueryTypes.SELECT});
async function audit(org:string,user:string,entityType:string,entityId:string,action:string,details:object={}){
 await sequelize.query("INSERT INTO finance_audit_logs(id,organization_id,actor_user_id,entity_type,entity_id,action,details) VALUES(:id,:org,:user,:type,:entity,:action,:details)",{replacements:{id:randomUUID(),org,user,type:entityType,entity:entityId,action,details:JSON.stringify(details)}});
}
function csvCell(value:unknown){
 const raw=String(value??"");
 const safe=/^[\s\u0000-\u001f]*[=+\-@]/.test(raw)?"'"+raw:raw;
 return '"'+safe.replace(/"/g,'""')+'"';
}
const dateRange=(req:any)=>({from:String(req.query.from||new Date().getFullYear()+"-01-01"),to:String(req.query.to||new Date().toISOString().slice(0,10))});

financeRouter.get("/participants",canRead,async(req,res)=>{
 try{
  const rows=await select<Row>(`SELECT id,full_name AS "fullName"
   FROM organization_participants
   WHERE organization_id=:org AND status='ACTIVE'
   ORDER BY full_name ASC`,{org:req.auth!.organizationId});
  return res.json({success:true,data:rows});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_PARTICIPANTS_FAILED",message:"Não foi possível carregar a lista de membros."}});}
});

financeRouter.get("/dashboard",canRead,async(req,res)=>{
 const org=req.auth!.organizationId;
 try{
  const [totals]=await select<Row>(`SELECT
   COALESCE(SUM(CASE WHEN direction='INCOME' AND status='APPROVED' THEN amount ELSE 0 END),0)::numeric(14,2) AS income,
   COALESCE(SUM(CASE WHEN direction='EXPENSE' AND status='APPROVED' THEN amount ELSE 0 END),0)::numeric(14,2) AS expenses,
   COUNT(*) FILTER(WHERE status='PENDING')::int AS pending_count,
   COUNT(*) FILTER(WHERE status='APPROVED')::int AS approved_count
   FROM finance_transactions WHERE organization_id=:org AND transaction_date BETWEEN :from AND :to`,{org,...dateRange(req)});
  const accounts=await select<Row>(`SELECT a.id,a.name,a.account_type AS "accountType",a.opening_balance AS "openingBalance",a.currency,
   (a.opening_balance+COALESCE(SUM(CASE WHEN t.status='APPROVED' AND t.direction='INCOME' THEN t.amount WHEN t.status='APPROVED' AND t.direction='EXPENSE' THEN -t.amount ELSE 0 END),0))::numeric(14,2) AS balance
   FROM finance_accounts a LEFT JOIN finance_transactions t ON t.account_id=a.id AND t.organization_id=a.organization_id
   WHERE a.organization_id=:org AND a.is_active=TRUE GROUP BY a.id ORDER BY a.name`,{org});
  const pending=await select<Row>(`SELECT id,direction,description,amount,transaction_date AS "transactionDate",category FROM finance_transactions WHERE organization_id=:org AND status='PENDING' ORDER BY submitted_at ASC LIMIT 8`,{org});
  const budget=await select<Row>(`SELECT id,fiscal_year AS "fiscalYear",title,status FROM finance_budgets WHERE organization_id=:org AND fiscal_year=:year ORDER BY created_at DESC LIMIT 1`,{org,year:new Date().getFullYear()});
  return res.json({success:true,data:{period:dateRange(req),totals,accounts,pending,budget:budget[0]??null}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_DASHBOARD_FAILED",message:"Não foi possível carregar o painel financeiro."}});}
});

financeRouter.get("/accounts",canRead,async(req,res)=>{
 try{const rows=await select<Row>(`SELECT a.id,a.name,a.account_type AS "accountType",a.opening_balance AS "openingBalance",a.currency,a.description,a.is_active AS "isActive",
 (a.opening_balance+COALESCE(SUM(CASE WHEN t.status='APPROVED' AND t.direction='INCOME' THEN t.amount WHEN t.status='APPROVED' AND t.direction='EXPENSE' THEN -t.amount ELSE 0 END),0))::numeric(14,2) AS balance
 FROM finance_accounts a LEFT JOIN finance_transactions t ON t.account_id=a.id AND t.organization_id=a.organization_id WHERE a.organization_id=:org GROUP BY a.id ORDER BY a.is_active DESC,a.name`,{org:req.auth!.organizationId});
 return res.json({success:true,data:rows});}catch{return res.status(500).json({success:false,error:{code:"FINANCE_ACCOUNTS_FAILED",message:"Não foi possível carregar as contas."}});}
});
financeRouter.post("/accounts",canManage,async(req,res)=>{
 const p=accountSchema.safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Dados da conta inválidos.",details:p.error.flatten()}});
 const id=randomUUID(),org=req.auth!.organizationId;
 try{const rows=await select<Row>(`INSERT INTO finance_accounts(id,organization_id,name,account_type,opening_balance,description,created_by) VALUES(:id,:org,:name,:type,:balance,:description,:user) RETURNING id,name,account_type AS "accountType",opening_balance AS "openingBalance",description,is_active AS "isActive"`,{id,org,name:p.data.name,type:p.data.accountType,balance:p.data.openingBalance,description:p.data.description??null,user:req.auth!.userId});
 await audit(org,req.auth!.userId,"ACCOUNT",id,"CREATED");return res.status(201).json({success:true,data:rows[0]});}
 catch(e){const msg=String(e);return res.status(409).json({success:false,error:{code:"FINANCE_ACCOUNT_CREATE_FAILED",message:msg.includes("uq_finance_account_org_name")?"Já existe uma conta com este nome.":"Não foi possível criar a conta."}});}
});

financeRouter.get("/budgets",canRead,async(req,res)=>{
 try{const budgets=await select<Row>(`SELECT id,fiscal_year AS "fiscalYear",title,period_start AS "periodStart",period_end AS "periodEnd",status,notes,created_at AS "createdAt",submitted_at AS "submittedAt",approved_at AS "approvedAt" FROM finance_budgets WHERE organization_id=:org ORDER BY fiscal_year DESC,created_at DESC`,{org:req.auth!.organizationId});
 const ids=budgets.map(b=>b.id);const lines=ids.length?await select<Row>(`SELECT id,budget_id AS "budgetId",direction,category,description,planned_amount AS "plannedAmount" FROM finance_budget_lines WHERE organization_id=:org AND budget_id IN (:ids) ORDER BY direction,category`,{org:req.auth!.organizationId,ids}):[];
 return res.json({success:true,data:budgets.map(b=>({...b,lines:lines.filter(l=>l.budgetId===b.id)}))});}
 catch{return res.status(500).json({success:false,error:{code:"FINANCE_BUDGETS_FAILED",message:"Não foi possível carregar os orçamentos."}});}
});
financeRouter.post("/budgets",canManage,async(req,res)=>{
 const p=budgetSchema.safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Verifique os dados e as linhas do orçamento.",details:p.error.flatten()}});
 if(p.data.periodEnd<p.data.periodStart)return res.status(400).json({success:false,error:{code:"INVALID_PERIOD",message:"A data final deve ser posterior à data inicial."}});
 const org=req.auth!.organizationId,id=randomUUID();
 try{await sequelize.transaction(async t=>{
  await sequelize.query(`INSERT INTO finance_budgets(id,organization_id,fiscal_year,title,period_start,period_end,notes,created_by) VALUES(:id,:org,:year,:title,:start,:end,:notes,:user)`,{transaction:t,replacements:{id,org,year:p.data.fiscalYear,title:p.data.title,start:p.data.periodStart,end:p.data.periodEnd,notes:p.data.notes??null,user:req.auth!.userId}});
  for(const line of p.data.lines)await sequelize.query(`INSERT INTO finance_budget_lines(id,organization_id,budget_id,direction,category,description,planned_amount) VALUES(:id,:org,:budget,:direction,:category,:description,:amount)`,{transaction:t,replacements:{id:randomUUID(),org,budget:id,direction:line.direction,category:line.category,description:line.description??null,amount:line.plannedAmount}});
 });await audit(org,req.auth!.userId,"BUDGET",id,"CREATED");return res.status(201).json({success:true,data:{id,status:"DRAFT"}});}
 catch{return res.status(500).json({success:false,error:{code:"FINANCE_BUDGET_CREATE_FAILED",message:"Não foi possível criar o orçamento."}});}
});
financeRouter.patch("/budgets/:id/status",async(req,res,next)=>{
 if(req.body?.action==="APPROVE"||req.body?.action==="RETURN")return directorOnly(req,res,next);
 return canManage(req,res,next);
},async(req,res)=>{
 const action=z.enum(["SUBMIT","APPROVE","RETURN"]).safeParse(req.body?.action);if(!action.success)return res.status(400).json({success:false,error:{code:"INVALID_ACTION",message:"Acção inválida."}});
 const org=req.auth!.organizationId,id=req.params.id;
 try{const rows=await select<Row>("SELECT id,status FROM finance_budgets WHERE id=:id AND organization_id=:org",{id,org});if(!rows[0])return res.status(404).json({success:false,error:{code:"BUDGET_NOT_FOUND",message:"Orçamento não encontrado."}});
 const current=rows[0].status;let status=current,extra="";
 if(action.data==="SUBMIT"&&["DRAFT","RETURNED"].includes(current)){status="PENDING";extra=",submitted_at=CURRENT_TIMESTAMP,approved_by=NULL,approved_at=NULL";}
 else if(action.data==="APPROVE"&&current==="PENDING"){status="APPROVED";extra=",approved_by=:user,approved_at=CURRENT_TIMESTAMP";}
 else if(action.data==="RETURN"&&current==="PENDING"){status="RETURNED";extra=",approved_by=:user,approved_at=CURRENT_TIMESTAMP";}
 else return res.status(409).json({success:false,error:{code:"INVALID_BUDGET_TRANSITION",message:"Não é possível executar esta acção neste estado."}});
 await sequelize.query(`UPDATE finance_budgets SET status=:status,updated_at=CURRENT_TIMESTAMP ${extra} WHERE id=:id AND organization_id=:org`,{replacements:{status,id,org,user:req.auth!.userId}});
 await audit(org,req.auth!.userId,"BUDGET",id,action.data,{from:current,to:status,reason:req.body?.reason??null});
 return res.json({success:true,data:{id,status}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_BUDGET_STATUS_FAILED",message:"Não foi possível actualizar o estado do orçamento."}});}
});

financeRouter.get("/transactions",canRead,async(req,res)=>{
 const {from,to}=dateRange(req);const status=String(req.query.status||"ALL"),direction=String(req.query.direction||"ALL");
 try{const rows=await select<Row>(`SELECT t.id,t.direction,t.category,t.description,t.amount,t.transaction_date AS "transactionDate",t.payment_method AS "paymentMethod",t.reference_number AS "referenceNumber",t.counterparty,t.proof_reference AS "proofReference",t.notes,t.status,t.submitted_at AS "submittedAt",t.approved_at AS "approvedAt",a.name AS "accountName",p.full_name AS "participantName",t.contribution_id AS "contributionId",t.participant_id AS "participantId",t.budget_line_id AS "budgetLineId",t.account_id AS "accountId",t.created_by AS "createdBy"
 FROM finance_transactions t JOIN finance_accounts a ON a.id=t.account_id LEFT JOIN organization_participants p ON p.id=t.participant_id AND p.organization_id=t.organization_id
 WHERE t.organization_id=:org AND t.transaction_date BETWEEN :from AND :to AND (:status='ALL' OR t.status=:status) AND (:direction='ALL' OR t.direction=:direction)
 ORDER BY t.transaction_date DESC,t.created_at DESC LIMIT 500`,{org:req.auth!.organizationId,from,to,status,direction});
 return res.json({success:true,data:rows});}catch{return res.status(500).json({success:false,error:{code:"FINANCE_TRANSACTIONS_FAILED",message:"Não foi possível carregar os movimentos."}});}
});
financeRouter.post("/transactions",canManage,async(req,res)=>{
 const p=transactionSchema.safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Verifique os dados do movimento.",details:p.error.flatten()}});
 const org=req.auth!.organizationId,id=randomUUID();
 try{
  const account=await select<Row>("SELECT id FROM finance_accounts WHERE id=:id AND organization_id=:org AND is_active=TRUE",{id:p.data.accountId,org});if(!account[0])return res.status(400).json({success:false,error:{code:"INVALID_ACCOUNT",message:"Seleccione uma conta activa da organização."}});
  if(p.data.participantId){const member=await select<Row>("SELECT id FROM organization_participants WHERE id=:id AND organization_id=:org",{id:p.data.participantId,org});if(!member[0])return res.status(400).json({success:false,error:{code:"INVALID_MEMBER",message:"O membro indicado não pertence à organização."}});}
  if(p.data.contributionId){const contribution=await select<Row>("SELECT id FROM finance_contributions WHERE id=:id AND organization_id=:org",{id:p.data.contributionId,org});if(!contribution[0]||p.data.direction!=="INCOME")return res.status(400).json({success:false,error:{code:"INVALID_CONTRIBUTION",message:"A contribuição indicada não existe ou não corresponde a uma receita."}});}
  if(p.data.budgetLineId){const line=await select<Row>("SELECT id,direction FROM finance_budget_lines l JOIN finance_budgets b ON b.id=l.budget_id WHERE l.id=:id AND l.organization_id=:org AND b.status='APPROVED'",{id:p.data.budgetLineId,org});if(!line[0]||line[0].direction!==p.data.direction)return res.status(400).json({success:false,error:{code:"INVALID_BUDGET_LINE",message:"A rubrica orçamental não corresponde ao tipo do movimento ou não está aprovada."}});}
  const d=p.data;const rows=await select<Row>(`INSERT INTO finance_transactions(id,organization_id,account_id,budget_line_id,contribution_id,participant_id,direction,category,description,amount,transaction_date,payment_method,reference_number,counterparty,proof_reference,notes,created_by)
  VALUES(:id,:org,:account,:budget,:contribution,:participant,:direction,:category,:description,:amount,:date,:method,:reference,:counterparty,:proof,:notes,:user) RETURNING id,status,direction,amount`,{id,org,account:d.accountId,budget:d.budgetLineId??null,contribution:d.contributionId??null,participant:d.participantId??null,direction:d.direction,category:d.category,description:d.description,amount:d.amount,date:d.transactionDate,method:d.paymentMethod,reference:d.referenceNumber??null,counterparty:d.counterparty??null,proof:d.proofReference??null,notes:d.notes??null,user:req.auth!.userId});
  await audit(org,req.auth!.userId,"TRANSACTION",id,"CREATED");return res.status(201).json({success:true,data:rows[0]});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_TRANSACTION_CREATE_FAILED",message:"Não foi possível registar o movimento."}});}
});

financeRouter.patch("/transactions/:id",canManage,async(req,res)=>{
 const p=transactionSchema.safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Verifique os dados do movimento.",details:p.error.flatten()}});
 const org=req.auth!.organizationId,id=req.params.id;
 try{
  const current=await select<Row>("SELECT id,status FROM finance_transactions WHERE id=:id AND organization_id=:org",{id,org});
  if(!current[0])return res.status(404).json({success:false,error:{code:"TRANSACTION_NOT_FOUND",message:"Movimento não encontrado."}});
  if(!["DRAFT","RETURNED"].includes(current[0].status))return res.status(409).json({success:false,error:{code:"TRANSACTION_LOCKED",message:"Só é possível editar movimentos em rascunho ou devolvidos."}});
  const d=p.data;const account=await select<Row>("SELECT id FROM finance_accounts WHERE id=:account AND organization_id=:org AND is_active=TRUE",{account:d.accountId,org});
  if(!account[0])return res.status(400).json({success:false,error:{code:"INVALID_ACCOUNT",message:"Seleccione uma conta activa."}});
  if(d.participantId){const member=await select<Row>("SELECT id FROM organization_participants WHERE id=:id AND organization_id=:org",{id:d.participantId,org});if(!member[0])return res.status(400).json({success:false,error:{code:"INVALID_MEMBER",message:"Membro inválido."}});}
  if(d.contributionId){const c=await select<Row>("SELECT id FROM finance_contributions WHERE id=:id AND organization_id=:org",{id:d.contributionId,org});if(!c[0]||d.direction!=="INCOME")return res.status(400).json({success:false,error:{code:"INVALID_CONTRIBUTION",message:"Contribuição inválida."}});}
  if(d.budgetLineId){const l=await select<Row>("SELECT l.id,l.direction FROM finance_budget_lines l JOIN finance_budgets b ON b.id=l.budget_id WHERE l.id=:id AND l.organization_id=:org AND b.status='APPROVED'",{id:d.budgetLineId,org});if(!l[0]||l[0].direction!==d.direction)return res.status(400).json({success:false,error:{code:"INVALID_BUDGET_LINE",message:"Rubrica orçamental inválida."}});}
  await sequelize.query(`UPDATE finance_transactions SET account_id=:account,budget_line_id=:budget,contribution_id=:contribution,participant_id=:participant,direction=:direction,category=:category,description=:description,amount=:amount,transaction_date=:date,payment_method=:method,reference_number=:reference,counterparty=:counterparty,proof_reference=:proof,notes=:notes,updated_at=CURRENT_TIMESTAMP WHERE id=:id AND organization_id=:org`,{replacements:{id,org,account:d.accountId,budget:d.budgetLineId??null,contribution:d.contributionId??null,participant:d.participantId??null,direction:d.direction,category:d.category,description:d.description,amount:d.amount,date:d.transactionDate,method:d.paymentMethod,reference:d.referenceNumber??null,counterparty:d.counterparty??null,proof:d.proofReference??null,notes:d.notes??null}});
  await audit(org,req.auth!.userId,"TRANSACTION",id,"UPDATED");return res.json({success:true,data:{id,status:current[0].status}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_TRANSACTION_UPDATE_FAILED",message:"Não foi possível actualizar o movimento."}});}
});

financeRouter.patch("/transactions/:id/status",async(req,res,next)=>{
 if(["APPROVE","RETURN","REJECT"].includes(String(req.body?.action)))return directorOnly(req,res,next);
 return canManage(req,res,next);
},async(req,res)=>{
 const parsed=z.object({action:z.enum(["SUBMIT","APPROVE","RETURN","REJECT"]),reason:z.string().max(1000).optional()}).safeParse(req.body);if(!parsed.success)return res.status(400).json({success:false,error:{code:"INVALID_ACTION",message:"Acção ou justificação inválida."}});
 const {action,reason}=parsed.data,org=req.auth!.organizationId,id=req.params.id;
 try{const rows=await select<Row>("SELECT id,status FROM finance_transactions WHERE id=:id AND organization_id=:org",{id,org});if(!rows[0])return res.status(404).json({success:false,error:{code:"TRANSACTION_NOT_FOUND",message:"Movimento não encontrado."}});
 const current=rows[0].status;let status=current,sqlExtra="";
 if(action==="SUBMIT"&&["DRAFT","RETURNED"].includes(current)){status="PENDING";sqlExtra=",submitted_at=CURRENT_TIMESTAMP,approved_by=NULL,approved_at=NULL";}
 else if(action==="APPROVE"&&current==="PENDING"){status="APPROVED";sqlExtra=",approved_by=:user,approved_at=CURRENT_TIMESTAMP";}
 else if(action==="RETURN"&&current==="PENDING"){status="RETURNED";sqlExtra=",approved_by=:user,approved_at=CURRENT_TIMESTAMP";}
 else if(action==="REJECT"&&current==="PENDING"){status="REJECTED";sqlExtra=",approved_by=:user,approved_at=CURRENT_TIMESTAMP";}
 else return res.status(409).json({success:false,error:{code:"INVALID_TRANSACTION_TRANSITION",message:"Não é possível executar esta acção neste estado."}});
 await sequelize.query(`UPDATE finance_transactions SET status=:status,notes=CASE WHEN :reason IS NULL THEN notes ELSE COALESCE(notes,'')||E'\\nDevolução/Rejeição: '||:reason END,updated_at=CURRENT_TIMESTAMP ${sqlExtra} WHERE id=:id AND organization_id=:org`,{replacements:{status,id,org,user:req.auth!.userId,reason:reason??null}});
 await audit(org,req.auth!.userId,"TRANSACTION",id,action,{from:current,to:status,reason:reason??null});
 return res.json({success:true,data:{id,status}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_TRANSACTION_STATUS_FAILED",message:"Não foi possível actualizar o movimento."}});}
});

financeRouter.get("/contributions",canRead,async(req,res)=>{
 try{const rows=await select<Row>(`SELECT c.id,c.title,c.contribution_type AS "contributionType",c.expected_amount AS "expectedAmount",c.due_date AS "dueDate",c.period_label AS "periodLabel",c.status,p.full_name AS "participantName",c.participant_id AS "participantId",
 COALESCE(SUM(t.amount) FILTER(WHERE t.status='APPROVED'),0)::numeric(14,2) AS received,
 GREATEST(c.expected_amount-COALESCE(SUM(t.amount) FILTER(WHERE t.status='APPROVED'),0),0)::numeric(14,2) AS outstanding
 FROM finance_contributions c LEFT JOIN organization_participants p ON p.id=c.participant_id AND p.organization_id=c.organization_id LEFT JOIN finance_transactions t ON t.contribution_id=c.id AND t.organization_id=c.organization_id
 WHERE c.organization_id=:org GROUP BY c.id,p.full_name ORDER BY c.created_at DESC LIMIT 500`,{org:req.auth!.organizationId});return res.json({success:true,data:rows});}
 catch{return res.status(500).json({success:false,error:{code:"FINANCE_CONTRIBUTIONS_FAILED",message:"Não foi possível carregar as contribuições."}});}
});
financeRouter.post("/contributions",canManage,async(req,res)=>{
 const p=contributionSchema.safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Dados da contribuição inválidos.",details:p.error.flatten()}});
 const org=req.auth!.organizationId,id=randomUUID();
 try{if(p.data.participantId){const member=await select<Row>("SELECT id FROM organization_participants WHERE id=:id AND organization_id=:org",{id:p.data.participantId,org});if(!member[0])return res.status(400).json({success:false,error:{code:"INVALID_MEMBER",message:"O membro indicado não pertence à organização."}});}
 const d=p.data;await sequelize.query(`INSERT INTO finance_contributions(id,organization_id,participant_id,title,contribution_type,expected_amount,due_date,period_label,notes,created_by) VALUES(:id,:org,:participant,:title,:type,:amount,:due,:period,:notes,:user)`,{replacements:{id,org,participant:d.participantId??null,title:d.title,type:d.contributionType,amount:d.expectedAmount,due:d.dueDate??null,period:d.periodLabel??null,notes:d.notes??null,user:req.auth!.userId}});
 await audit(org,req.auth!.userId,"CONTRIBUTION",id,"CREATED");return res.status(201).json({success:true,data:{id,status:"OPEN"}});}
 catch{return res.status(500).json({success:false,error:{code:"FINANCE_CONTRIBUTION_CREATE_FAILED",message:"Não foi possível registar a contribuição."}});}
});

financeRouter.get("/report",canRead,async(req,res)=>{
 const {from,to}=dateRange(req);if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||to<from)return res.status(400).json({success:false,error:{code:"INVALID_PERIOD",message:"Indique um período válido."}});
 try{const [totals]=await select<Row>(`SELECT COALESCE(SUM(CASE WHEN direction='INCOME' AND status='APPROVED' THEN amount ELSE 0 END),0)::numeric(14,2) AS income,COALESCE(SUM(CASE WHEN direction='EXPENSE' AND status='APPROVED' THEN amount ELSE 0 END),0)::numeric(14,2) AS expenses,COUNT(*) FILTER(WHERE status='PENDING')::int AS pending FROM finance_transactions WHERE organization_id=:org AND transaction_date BETWEEN :from AND :to`,{org:req.auth!.organizationId,from,to});
 const categories=await select<Row>(`SELECT direction,category,SUM(amount)::numeric(14,2) AS total,COUNT(*)::int AS movements FROM finance_transactions WHERE organization_id=:org AND transaction_date BETWEEN :from AND :to AND status='APPROVED' GROUP BY direction,category ORDER BY direction,category`,{org:req.auth!.organizationId,from,to});
 const budget=await select<Row>(`SELECT b.id,b.title,b.status,l.direction,l.category,l.planned_amount AS "plannedAmount",COALESCE(SUM(t.amount) FILTER(WHERE t.status='APPROVED'),0)::numeric(14,2) AS executed FROM finance_budgets b JOIN finance_budget_lines l ON l.budget_id=b.id LEFT JOIN finance_transactions t ON t.budget_line_id=l.id AND t.organization_id=b.organization_id AND t.transaction_date BETWEEN :from AND :to WHERE b.organization_id=:org AND b.status='APPROVED' AND b.period_start<=:to AND b.period_end>=:from GROUP BY b.id,l.id ORDER BY l.direction,l.category`,{org:req.auth!.organizationId,from,to});
 const accounts=await select<Row>(`SELECT a.name,a.account_type AS "accountType",a.currency,(a.opening_balance+COALESCE(SUM(CASE WHEN t.status='APPROVED' AND t.direction='INCOME' THEN t.amount WHEN t.status='APPROVED' AND t.direction='EXPENSE' THEN -t.amount ELSE 0 END),0))::numeric(14,2) AS balance FROM finance_accounts a LEFT JOIN finance_transactions t ON t.account_id=a.id AND t.organization_id=a.organization_id WHERE a.organization_id=:org AND a.is_active=TRUE GROUP BY a.id ORDER BY a.name`,{org:req.auth!.organizationId});
 const plannedIncome=budget.filter(x=>x.direction==="INCOME").reduce((n,x)=>n+Number(x.plannedAmount),0);const collectedIncome=budget.filter(x=>x.direction==="INCOME").reduce((n,x)=>n+Number(x.executed),0);const budgetCompliance=plannedIncome>0?Math.round(collectedIncome/plannedIncome*10000)/100:0;
  return res.json({success:true,data:{period:{from,to},totals,balance:Number(totals.income)-Number(totals.expenses),categories,budget,budgetCompliance:{plannedIncome,collectedIncome,percentage:budgetCompliance},accounts,generatedAt:new Date().toISOString()}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_REPORT_FAILED",message:"Não foi possível gerar a prestação de contas."}});}
});

financeRouter.get("/statement",canRead,async(req,res)=>{
 const {from,to}=dateRange(req);
 try{const rows=await select<Row>(`SELECT id,period_start AS "periodStart",period_end AS "periodEnd",introduction,constitution,objectives,work_developed AS "workDeveloped",participations,difficulties,perspectives,financial_state AS "financialState",characterization,conclusion,status,submitted_at AS "submittedAt",reviewed_at AS "reviewedAt" FROM finance_statements WHERE organization_id=:org AND period_start=:from AND period_end=:to LIMIT 1`,{org:req.auth!.organizationId,from,to});return res.json({success:true,data:rows[0]??null});}
 catch{return res.status(500).json({success:false,error:{code:"FINANCE_STATEMENT_FAILED",message:"Não foi possível carregar o texto do relatório."}});}
});
financeRouter.post("/statement",treasurerOnly,async(req,res)=>{
 const p=statementSchema.safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"VALIDATION_ERROR",message:"Verifique o conteúdo do relatório.",details:p.error.flatten()}});
 const org=req.auth!.organizationId,id=randomUUID(),d=p.data;
 try{
  const old=await select<Row>("SELECT id,status FROM finance_statements WHERE organization_id=:org AND period_start=:start AND period_end=:end",{org,start:d.periodStart,end:d.periodEnd});
  if(old[0]&&!["DRAFT","RETURNED"].includes(old[0].status))return res.status(409).json({success:false,error:{code:"STATEMENT_LOCKED",message:"O relatório já foi submetido e aguarda validação; não pode ser alterado."}});
  if(old[0]){await sequelize.query(`UPDATE finance_statements SET introduction=:introduction,constitution=:constitution,objectives=:objectives,work_developed=:work,participations=:participations,difficulties=:difficulties,perspectives=:perspectives,financial_state=:state,characterization=:characterization,conclusion=:conclusion,updated_at=CURRENT_TIMESTAMP WHERE id=:id AND organization_id=:org`,{replacements:{id:old[0].id,org,introduction:d.introduction??null,constitution:d.constitution??null,objectives:d.objectives??null,work:d.workDeveloped??null,participations:d.participations??null,difficulties:d.difficulties??null,perspectives:d.perspectives??null,state:d.financialState??null,characterization:d.characterization??null,conclusion:d.conclusion??null}});await audit(org,req.auth!.userId,"STATEMENT",old[0].id,"UPDATED");return res.json({success:true,data:{id:old[0].id,status:old[0].status}});}
  await sequelize.query(`INSERT INTO finance_statements(id,organization_id,period_start,period_end,introduction,constitution,objectives,work_developed,participations,difficulties,perspectives,financial_state,characterization,conclusion,created_by) VALUES(:id,:org,:start,:end,:introduction,:constitution,:objectives,:work,:participations,:difficulties,:perspectives,:state,:characterization,:conclusion,:user)`,{replacements:{id,org,start:d.periodStart,end:d.periodEnd,introduction:d.introduction??null,constitution:d.constitution??null,objectives:d.objectives??null,work:d.workDeveloped??null,participations:d.participations??null,difficulties:d.difficulties??null,perspectives:d.perspectives??null,state:d.financialState??null,characterization:d.characterization??null,conclusion:d.conclusion??null,user:req.auth!.userId}});
  await audit(org,req.auth!.userId,"STATEMENT",id,"CREATED");return res.status(201).json({success:true,data:{id,status:"DRAFT"}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_STATEMENT_SAVE_FAILED",message:"Não foi possível guardar o relatório."}});}
});
financeRouter.patch("/statement/:id/status",async(req,res,next)=>{if(["APPROVE","RETURN"].includes(String(req.body?.action)))return directorOnly(req,res,next);return treasurerOnly(req,res,next);},async(req,res)=>{
 const p=z.object({action:z.enum(["SUBMIT","APPROVE","RETURN"])}).safeParse(req.body);if(!p.success)return res.status(400).json({success:false,error:{code:"INVALID_ACTION",message:"Acção inválida."}});
 const org=req.auth!.organizationId,id=req.params.id;
 try{const rows=await select<Row>("SELECT id,status FROM finance_statements WHERE id=:id AND organization_id=:org",{id,org});if(!rows[0])return res.status(404).json({success:false,error:{code:"STATEMENT_NOT_FOUND",message:"Relatório não encontrado."}});
 const current=rows[0].status;const next=p.data.action==="SUBMIT"&&["DRAFT","RETURNED"].includes(current)?"PENDING":p.data.action==="APPROVE"&&current==="PENDING"?"APPROVED":p.data.action==="RETURN"&&current==="PENDING"?"RETURNED":null;
 if(!next)return res.status(409).json({success:false,error:{code:"INVALID_STATEMENT_TRANSITION",message:"Não é possível executar esta acção neste estado."}});
 await sequelize.query("UPDATE finance_statements SET status=:status,submitted_at=CASE WHEN :status='PENDING' THEN CURRENT_TIMESTAMP ELSE submitted_at END,reviewed_by=CASE WHEN :status IN ('APPROVED','RETURNED') THEN :user ELSE NULL END,reviewed_at=CASE WHEN :status IN ('APPROVED','RETURNED') THEN CURRENT_TIMESTAMP ELSE NULL END,updated_at=CURRENT_TIMESTAMP WHERE id=:id AND organization_id=:org",{replacements:{status:next,user:req.auth!.userId,id,org}});
 await audit(org,req.auth!.userId,"STATEMENT",id,p.data.action,{from:current,to:next});return res.json({success:true,data:{id,status:next}});
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_STATEMENT_STATUS_FAILED",message:"Não foi possível actualizar o relatório."}});}
});

financeRouter.get("/report.csv",canManage,async(req,res)=>{
 const {from,to}=dateRange(req);
 try{const rows=await select<Row>(`SELECT t.transaction_date AS date,t.direction,t.category,t.description,t.amount,t.payment_method AS method,t.reference_number AS reference,t.counterparty,a.name AS account,t.status FROM finance_transactions t JOIN finance_accounts a ON a.id=t.account_id WHERE t.organization_id=:org AND t.transaction_date BETWEEN :from AND :to ORDER BY t.transaction_date,t.created_at`,{org:req.auth!.organizationId,from,to});
 const header=["Data","Tipo","Categoria","Descrição","Valor (Kz)","Meio","Referência","Entidade","Conta","Estado"];
 const csv="\uFEFF"+[header.map(csvCell).join(";"),...rows.map(r=>[r.date,r.direction==="INCOME"?"Receita":"Despesa",r.category,r.description,r.amount,r.method,r.reference,r.counterparty,r.account,r.status].map(csvCell).join(";"))].join("\r\n");
 res.setHeader("Content-Type","text/csv; charset=utf-8");res.setHeader("Content-Disposition",`attachment; filename="prestacao-contas-${from}-${to}.csv"`);return res.status(200).send(csv);
 }catch{return res.status(500).json({success:false,error:{code:"FINANCE_EXPORT_FAILED",message:"Não foi possível exportar os movimentos."}});}
});
financeRouter.get("/audit",directorOnly,async(req,res)=>{
 try{const rows=await select<Row>(`SELECT a.id,a.entity_type AS "entityType",a.entity_id AS "entityId",a.action,a.details,a.created_at AS "createdAt",u.full_name AS "actorName" FROM finance_audit_logs a JOIN users u ON u.id=a.actor_user_id WHERE a.organization_id=:org ORDER BY a.created_at DESC LIMIT 200`,{org:req.auth!.organizationId});return res.json({success:true,data:rows});}
 catch{return res.status(500).json({success:false,error:{code:"FINANCE_AUDIT_FAILED",message:"Não foi possível consultar a auditoria."}});}
});
