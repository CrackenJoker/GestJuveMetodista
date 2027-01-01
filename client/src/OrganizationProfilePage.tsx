import { FormEvent, useEffect, useMemo, useState } from "react";

type Profile = {
  theme: string; scriptureReference: string; vision: string; generalObjective: string;
  specificObjectives: string[]; goals: string[]; geographicDistribution: Array<{area:string;youthCount:number|null}>;
  socialProfile: string; estimatedYouthCount: number|null; assemblyName: string;
};
type Props = { accessToken: string; apiUrl: string; canManage: boolean };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
const empty: Profile = { theme:"", scriptureReference:"", vision:"", generalObjective:"", specificObjectives:[], goals:[], geographicDistribution:[], socialProfile:"", estimatedYouthCount:null, assemblyName:"" };
const listText=(items:string[])=>items.join("\n");
const parseList=(value:string)=>value.split("\n").map(x=>x.trim()).filter(Boolean);

function SectionHeading({number,title,description,complete}:{number:string;title:string;description:string;complete?:boolean}) {
  return <div className="institution-section-heading"><span className="institution-section-number">{number}</span><div><h2>{title}</h2><p>{description}</p></div>{complete!==undefined&&<span className={complete?"institution-complete":"institution-incomplete"}>{complete?"Preenchido":"Por preencher"}</span>}</div>;
}

export default function OrganizationProfilePage({accessToken,apiUrl,canManage}:Props) {
  const [profile,setProfile]=useState<Profile>(empty);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  useEffect(()=>{let active=true;(async()=>{try{
    const response=await fetch(`${apiUrl}/organization-profile`,{headers:{Authorization:`Bearer ${accessToken}`}});
    const body=await response.json() as Envelope<Profile>;
    if(!response.ok||!body.success)throw new Error(body.error?.message??"Falha ao carregar perfil.");
    if(active&&body.data)setProfile({...empty,...body.data});
  }catch(e){if(active)setError(e instanceof Error?e.message:"Falha ao carregar perfil.");}finally{if(active)setLoading(false);}})();return()=>{active=false;};},[apiUrl,accessToken]);
  const update=(key:keyof Profile,value:unknown)=>setProfile(current=>({...current,[key]:value}));
  const sections=useMemo(()=>[
    Boolean(profile.theme.trim()&&profile.scriptureReference.trim()&&profile.assemblyName.trim()),
    Boolean(profile.vision.trim()&&profile.generalObjective.trim()&&profile.specificObjectives.length&&profile.goals.length),
    profile.estimatedYouthCount!==null&&profile.estimatedYouthCount>=0&&Boolean(profile.geographicDistribution.length&&profile.socialProfile.trim())
  ],[profile]);
  const completed=sections.filter(Boolean).length;
  const geographicText=(profile.geographicDistribution??[]).map(x=>x.youthCount===null||x.youthCount===undefined?x.area:`${x.area} | ${x.youthCount}`).join("\n");
  async function save(event:FormEvent){event.preventDefault();setSaving(true);setError("");setNotice("");
    if(!profile.theme.trim()||!profile.assemblyName.trim()){setError("Preencha o tema institucional e o nome da Assembleia antes de guardar.");setSaving(false);return;}
    if(profile.estimatedYouthCount!==null&&(!Number.isInteger(profile.estimatedYouthCount)||profile.estimatedYouthCount<0)){setError("O número de jovens deve ser um número inteiro igual ou superior a zero.");setSaving(false);return;}
    if(profile.geographicDistribution.some(item=>!item.area.trim()||(item.youthCount!==null&&(!Number.isInteger(item.youthCount)||item.youthCount<0)))){setError("Verifique a distribuição geográfica: as quantidades devem ser números inteiros não negativos.");setSaving(false);return;}
    try{const response=await fetch(`${apiUrl}/organization-profile`,{method:"PUT",headers:{"Content-Type":"application/json",Authorization:`Bearer ${accessToken}`},body:JSON.stringify(profile)});
      const body=await response.json() as Envelope<{saved:boolean}>;if(!response.ok||!body.success)throw new Error(body.error?.message??"Não foi possível guardar.");
      setNotice("Perfil institucional guardado com sucesso.");
    }catch(e){setError(e instanceof Error?e.message:"Falha ao guardar perfil.");}finally{setSaving(false);}
  }
  return <div className="page-content organization-profile-page">
    <div className="page-heading institution-page-heading"><div><span className="eyebrow">GESTÃO DA ORGANIZAÇÃO</span><h1>Perfil institucional</h1><p>Defina a identidade, os objectivos e a caracterização da juventude. Estes dados servem de base ao Informe da Direcção.</p></div><div className="institution-heading-mark"><span>JIMU</span><strong>Perfil<br/>institucional</strong></div></div>
    <div className="institution-intro"><div className="institution-intro-icon">i</div><p><strong>Informação oficial da organização.</strong> Registe apenas dados aprovados ou confirmados pela Direcção. A informação agregada será utilizada nos relatórios institucionais.</p></div>
    {error&&<div className="error-message institution-feedback" role="alert">{error}</div>}{notice&&<div className="success-message institution-feedback" role="status">{notice}</div>}
    {loading?<div className="dashboard-loading">A carregar os dados institucionais…</div>:<>
      <div className="institution-progress"><div><span>COMPLETUDE DO PERFIL</span><strong>{completed} de 3 secções preenchidas</strong></div><div className="institution-progress-track"><span style={{width:`${completed/3*100}%`}}/></div><small>O progresso é indicativo; os campos em falta podem ser completados posteriormente.</small></div>
      <form className="profile-form institution-profile-form" onSubmit={save}>
        <section className="institution-form-card"><SectionHeading number="01" title="Identidade institucional" description="Identificação e referências que enquadram a organização." complete={sections[0]}/><div className="institution-fields-grid">
          <label className="institution-field institution-field-wide">Tema institucional <em>Obrigatório</em><input disabled={!canManage} maxLength={500} value={profile.theme??""} onChange={e=>update("theme",e.target.value)} placeholder="Tema aprovado para o período"/><small>Utilize a formulação oficial aprovada.</small></label>
          <label className="institution-field">Texto bíblico de referência<input disabled={!canManage} maxLength={180} value={profile.scriptureReference??""} onChange={e=>update("scriptureReference",e.target.value)} placeholder="Ex.: Filipenses 2:1–4"/><small>Livro, capítulo e versículos.</small></label>
          <label className="institution-field">Nome da Assembleia <em>Obrigatório</em><input disabled={!canManage} maxLength={180} value={profile.assemblyName??""} onChange={e=>update("assemblyName",e.target.value)} placeholder="Ex.: Assembleia de Balanço 2026"/></label>
        </div></section>
        <section className="institution-form-card"><SectionHeading number="02" title="Visão, objectivos e metas" description="Orientação estratégica aprovada para o período em referência." complete={sections[1]}/><div className="institution-fields-grid">
          <label className="institution-field institution-field-wide">Visão<textarea disabled={!canManage} rows={3} value={profile.vision??""} onChange={e=>update("vision",e.target.value)} placeholder="Descreva a visão institucional…"/></label>
          <label className="institution-field institution-field-wide">Objectivo geral<textarea disabled={!canManage} rows={3} value={profile.generalObjective??""} onChange={e=>update("generalObjective",e.target.value)} placeholder="Indique o objectivo geral…"/></label>
          <label className="institution-field">Objectivos específicos <span>Um objectivo por linha.</span><textarea disabled={!canManage} rows={5} value={listText(profile.specificObjectives??[])} onChange={e=>update("specificObjectives",parseList(e.target.value))} placeholder={"Objectivo específico 1\nObjectivo específico 2"}/><small>{profile.specificObjectives.length} objectivo(s) registado(s).</small></label>
          <label className="institution-field">Metas institucionais <span>Uma meta por linha.</span><textarea disabled={!canManage} rows={5} value={listText(profile.goals??[])} onChange={e=>update("goals",parseList(e.target.value))} placeholder={"Meta 1\nMeta 2"}/><small>{profile.goals.length} meta(s) registada(s).</small></label>
        </div></section>
        <section className="institution-form-card"><SectionHeading number="03" title="Caracterização da juventude" description="Dimensão e distribuição da organização, usando exclusivamente informação agregada." complete={sections[2]}/><div className="institution-fields-grid">
          <label className="institution-field">Número estimado/actual de jovens<input disabled={!canManage} type="number" min="0" step="1" value={profile.estimatedYouthCount??""} onChange={e=>update("estimatedYouthCount",e.target.value===""?null:Number(e.target.value))} placeholder="Ex.: 250"/><small>Use um número confirmado ou uma estimativa identificada como tal no relatório.</small></label>
          <label className="institution-field">Caracterização social agregada<textarea disabled={!canManage} rows={4} value={profile.socialProfile??""} onChange={e=>update("socialProfile",e.target.value)} placeholder="Descreva, de forma geral, as realidades sociais da juventude…"/><small>Não introduza nomes, contactos ou dados pessoais.</small></label>
          <label className="institution-field institution-field-wide">Distribuição geográfica <span>Uma área por linha. Formato: Localidade | quantidade (quantidade opcional).</span><textarea disabled={!canManage} rows={5} value={geographicText} onChange={e=>update("geographicDistribution",e.target.value.split("\n").map(line=>{const [area,count]=line.split("|");return {area:area.trim(),youthCount:count?.trim()?Number(count.trim()):null};}).filter(x=>x.area))} placeholder={"Luanda | 120\nIcolo e Bengo | 35\nOutra localidade"}/><small>{profile.geographicDistribution.length} área(s) registada(s).</small></label>
        </div></section>
        <div className="institution-form-footer">{canManage?<><span>As alterações só ficam disponíveis após guardar.</span><button className="primary-button" type="submit" disabled={saving}>{saving?"A guardar…":"Guardar perfil institucional"}</button></>:<p className="reports-note">Modo de consulta. Não tem permissão para alterar os dados institucionais.</p>}</div>
      </form>
    </>}
  </div>;
}
