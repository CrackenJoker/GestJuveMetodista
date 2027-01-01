import { FormEvent, useEffect, useState } from "react";

type Profile = {
  theme: string; scriptureReference: string; vision: string; generalObjective: string;
  specificObjectives: string[]; goals: string[]; geographicDistribution: Array<{area:string;youthCount:number|null}>;
  socialProfile: string; estimatedYouthCount: number|null; assemblyName: string;
};
type Props = { accessToken: string; apiUrl: string; canManage: boolean };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
const empty: Profile = { theme:"", scriptureReference:"", vision:"", generalObjective:"", specificObjectives:[], goals:[], geographicDistribution:[], socialProfile:"", estimatedYouthCount:null, assemblyName:"" };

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
  async function save(event:FormEvent){event.preventDefault();setSaving(true);setError("");setNotice("");
    try{const response=await fetch(`${apiUrl}/organization-profile`,{method:"PUT",headers:{"Content-Type":"application/json",Authorization:`Bearer ${accessToken}`},body:JSON.stringify(profile)});
      const body=await response.json() as Envelope<{saved:boolean}>;if(!response.ok||!body.success)throw new Error(body.error?.message??"Não foi possível guardar.");
      setNotice("Perfil institucional guardado com sucesso.");
    }catch(e){setError(e instanceof Error?e.message:"Falha ao guardar perfil.");}finally{setSaving(false);}
  }
  const listText=(items:string[])=>items.join("\n");
  const parseList=(value:string)=>value.split("\n").map(x=>x.trim()).filter(Boolean);
  return <div className="page-content organization-profile-page">
    <div className="page-heading"><div><span className="eyebrow">BASE DO INFORME DA DIRECÇÃO</span><h1>Perfil institucional</h1><p>Informações oficiais da organização usadas na elaboração dos relatórios.</p></div></div>
    {error&&<div className="error-message" role="alert">{error}</div>}{notice&&<div className="success-message" role="status">{notice}</div>}
    {loading?<div className="reports-empty">A carregar perfil institucional...</div>:<form className="profile-form" onSubmit={save}>
      <section className="reports-table-panel"><div className="section-title"><div><h2>Identidade institucional</h2><p>Informações que aparecem no enquadramento do Informe da Direcção.</p></div></div>
        <label>Tema institucional<input disabled={!canManage} maxLength={500} value={profile.theme??""} onChange={e=>update("theme",e.target.value)} placeholder="Tema aprovado para o período" /></label>
        <label>Texto bíblico de referência<input disabled={!canManage} maxLength={180} value={profile.scriptureReference??""} onChange={e=>update("scriptureReference",e.target.value)} placeholder="Ex.: Filipenses 2:..." /></label>
        <label>Nome da Assembleia<input disabled={!canManage} maxLength={180} value={profile.assemblyName??""} onChange={e=>update("assemblyName",e.target.value)} placeholder="Assembleia de Balanço..." /></label>
      </section>
      <section className="reports-table-panel"><div className="section-title"><div><h2>Visão e objectivos</h2><p>Registe os elementos institucionais aprovados, sem os confundir com propostas individuais.</p></div></div>
        <label>Visão<textarea disabled={!canManage} rows={3} value={profile.vision??""} onChange={e=>update("vision",e.target.value)} /></label>
        <label>Objectivo geral<textarea disabled={!canManage} rows={3} value={profile.generalObjective??""} onChange={e=>update("generalObjective",e.target.value)} /></label>
        <label>Objectivos específicos <small>Um objectivo por linha.</small><textarea disabled={!canManage} rows={5} value={listText(profile.specificObjectives??[])} onChange={e=>update("specificObjectives",parseList(e.target.value))} /></label>
        <label>Metas institucionais <small>Uma meta por linha.</small><textarea disabled={!canManage} rows={5} value={listText(profile.goals??[])} onChange={e=>update("goals",parseList(e.target.value))} /></label>
      </section>
      <section className="reports-table-panel"><div className="section-title"><div><h2>Caracterização da juventude</h2><p>Use dados agregados. Não introduza informações pessoais sensíveis neste campo.</p></div></div>
        <label>Número estimado/actual de jovens<input disabled={!canManage} type="number" min="0" value={profile.estimatedYouthCount??""} onChange={e=>update("estimatedYouthCount",e.target.value===""?null:Number(e.target.value))} /></label>
        <label>Distribuição geográfica <small>Uma área por linha, no formato: Localidade | quantidade (quantidade opcional).</small><textarea disabled={!canManage} rows={5} value={(profile.geographicDistribution??[]).map(x=>x.youthCount===null||x.youthCount===undefined?x.area:`${x.area} | ${x.youthCount}`).join("\n")} onChange={e=>update("geographicDistribution",e.target.value.split("\n").map(line=>{const [area,count]=line.split("|");return {area:area.trim(),youthCount:count?.trim()?Number(count.trim()):null};}).filter(x=>x.area))} /></label>
        <label>Caracterização social agregada<textarea disabled={!canManage} rows={4} value={profile.socialProfile??""} onChange={e=>update("socialProfile",e.target.value)} placeholder="Descrição agregada e não identificável dos estratos/realidades sociais." /></label>
      </section>
      {canManage?<div className="profile-actions"><button className="primary-button" type="submit" disabled={saving}>{saving?"A guardar...":"Guardar perfil institucional"}</button></div>:<p className="reports-note">Tem acesso de consulta. Apenas a Direcção e perfis com permissão de gestão podem alterar estes dados.</p>}
    </form>}
  </div>;
}
