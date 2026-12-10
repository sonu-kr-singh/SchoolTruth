import React,{useEffect,useMemo,useState}from'react';
import{Search,ChevronDown,ChevronUp}from'lucide-react';
import{Header,Status,SlaBadge}from'./ui';
import{EvidenceGallery}from'./evidence';
import{api}from'./api';

/* ---------- Complaint queue (admin) ---------- */
const TABS=[
 {key:'REVIEW',label:'Needs review',match:s=>['SUBMITTED','AI_ANALYZED','PENDING_REVIEW','PENDING_ADMIN_REVIEW'].includes(s)},
 {key:'EVIDENCE',label:'Needs evidence',match:s=>s==='NEEDS_MORE_EVIDENCE'},
 {key:'VERIFIED',label:'Verified',match:s=>s==='VERIFIED'},
 {key:'RESOLVED',label:'Resolved',match:s=>s==='RESOLVED'},
 {key:'REJECTED',label:'Rejected',match:s=>s==='REJECTED'},
 {key:'ALL',label:'All',match:()=>true}
];
const riskOf=r=>Number(r.aiAnalysis?.anomalyScore||0);
const dueAt=r=>r.sla?new Date(r.sla.dueAt).getTime():Infinity;
const SORTS={
 DUE:['Soonest deadline',(a,b)=>dueAt(a)-dueAt(b)||new Date(a.createdAt)-new Date(b.createdAt)],
 NEW:['Newest first',(a,b)=>new Date(b.createdAt)-new Date(a.createdAt)],
 OLD:['Oldest first',(a,b)=>new Date(a.createdAt)-new Date(b.createdAt)],
 RISK:['Highest risk first',(a,b)=>riskOf(b)-riskOf(a)||new Date(b.createdAt)-new Date(a.createdAt)]
};
const PAGE=10;

export function ComplaintQueue(){
 const[rows,setRows]=useState([]),[err,setErr]=useState(''),[tab,setTab]=useState('REVIEW'),[q,setQ]=useState(''),[risk,setRisk]=useState('ALL'),
  [district,setDistrict]=useState('ALL'),[sort,setSort]=useState('DUE'),[overdueOnly,setOverdueOnly]=useState(false),[group,setGroup]=useState(false),[shown,setShown]=useState(PAGE),[open,setOpen]=useState({});
 const load=()=>api('/reports').then(setRows).catch(e=>setErr(e.message));
 useEffect(()=>{load()},[]);
 useEffect(()=>{setShown(PAGE)},[tab,q,risk,district,sort,group,overdueOnly]);
 async function review(id,decision){const remarks=window.prompt('Add review notes (required for audit trail):','Evidence reviewed');if(remarks===null)return;try{await api(`/reports/${id}/review`,{method:'POST',body:JSON.stringify({decision,remarks})});load()}catch(e){setErr(e.message)}}
 async function resolve(id){try{await api(`/reports/${id}/resolve`,{method:'POST'});load()}catch(e){setErr(e.message)}}
 const counts=useMemo(()=>Object.fromEntries(TABS.map(t=>[t.key,rows.filter(r=>t.match(r.status)).length])),[rows]);
 const overdueN=useMemo(()=>Object.fromEntries(TABS.map(t=>[t.key,rows.filter(r=>t.match(r.status)&&r.sla?.state==='OVERDUE').length])),[rows]);
 const districts=useMemo(()=>[...new Set(rows.map(r=>r.school?.district).filter(Boolean))].sort(),[rows]);
 const list=useMemo(()=>{
  const t=TABS.find(x=>x.key===tab),needle=q.trim().toLowerCase();
  return rows.filter(r=>t.match(r.status)
   &&(!overdueOnly||r.sla?.state==='OVERDUE')
   &&(risk==='ALL'||(r.aiAnalysis?.riskLevel||'LOW')===risk)
   &&(district==='ALL'||r.school?.district===district)
   &&(!needle||`${r.school?.name||''} ${r.school?.district||''} ${r.description||''} ${r.infrastructure?.facilityType||''}`.toLowerCase().includes(needle)))
   .sort(SORTS[sort][1]);
 },[rows,tab,q,risk,district,sort,overdueOnly]);
 const visible=list.slice(0,shown);
 const groups=useMemo(()=>{
  if(!group)return[[null,visible]];
  const m=new Map();for(const r of visible){const k=r.school?.name||'School';(m.get(k)||m.set(k,[]).get(k)).push(r)}
  return[...m.entries()].sort((a,b)=>b[1].length-a[1].length);
 },[visible,group]);
 const card=r=>{
  const isOpen=!!open[r.id],level=r.aiAnalysis?.riskLevel||'LOW',last=r.verifications?.[0];
  return <article className="queue-row" key={r.id}>
   <div className="queue-main" onClick={()=>setOpen(o=>({...o,[r.id]:!o[r.id]}))}>
    <div className="queue-line">
     <span className="pill">{r.infrastructure?.facilityType?.replaceAll('_',' ')||'Infrastructure'}</span>
     <b>{r.school?.name}</b><small>{r.school?.district}</small>
     <span className="queue-spacer"/>
     <SlaBadge sla={r.sla} showLabel={false}/>
     {r.aiAnalysis&&<span className={`status ${level.toLowerCase()}`}>{level} · {Math.round(riskOf(r)*100)}%</span>}
     <Status status={r.status}/>
     <small className="queue-date">{new Date(r.createdAt).toLocaleDateString()}</small>
     {isOpen?<ChevronUp size={16}/>:<ChevronDown size={16}/>}
    </div>
    <p className="queue-desc">{r.description}</p>
   </div>
   {isOpen&&<div className="queue-detail">
    <small>Submitted by {r.user?.name||'User'} · {new Date(r.createdAt).toLocaleString()}</small>
    {r.sla&&<div><SlaBadge sla={r.sla}/></div>}
    <EvidenceGallery items={r.evidence||[]}/>
    {r.aiAnalysis&&<div className="ai-box"><b>AI risk triage · {level} ({Math.round(riskOf(r)*100)}%)</b><span>{r.aiAnalysis.predictedCategory} · {r.aiAnalysis.damageClass}</span><small>{r.aiAnalysis.explanation}</small><small><b>Next step:</b> {r.aiAnalysis.recommendedAction}</small></div>}
    {!!r.verifications?.length&&<div className="review-history"><b>Review history</b>{r.verifications.map(v=><div key={v.id}><small>{new Date(v.verifiedAt).toLocaleString()} · {v.reviewer?.name||'Admin'} · <b>{v.decision.replaceAll('_',' ')}</b>{v.remarks?` — ${v.remarks}`:''}</small></div>)}</div>}
    <div className="actions">
     {!['VERIFIED','REJECTED','RESOLVED'].includes(r.status)&&<><button onClick={()=>review(r.id,'VERIFIED')}>Verify</button><button onClick={()=>review(r.id,'NEEDS_MORE_EVIDENCE')}>Request evidence</button><button className="danger" onClick={()=>review(r.id,'REJECTED')}>Reject</button></>}
     {r.status==='VERIFIED'&&<button onClick={()=>resolve(r.id)}>Mark resolved</button>}
    </div>
   </div>}
   {!isOpen&&last&&<small className="queue-last">Last decision: {last.decision.replaceAll('_',' ')}{last.remarks?` — ${last.remarks}`:''}</small>}
  </article>};
 return <><Header title="Complaint verification" sub="Work through complaints by stage. Each tab is one step of the verification process."/>
  <div className="tabs">{TABS.map(t=><button key={t.key} className={`tab${tab===t.key?' active':''}`} onClick={()=>setTab(t.key)}>{t.label}<em>{counts[t.key]}</em>{overdueN[t.key]>0&&<em className="od" title="Overdue">{overdueN[t.key]} overdue</em>}</button>)}</div>
  <div className="toolbar">
   <div className="search-box"><Search size={15}/><input placeholder="Search school, district, facility or text" value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select value={risk} onChange={e=>setRisk(e.target.value)}><option value="ALL">All risk levels</option><option value="HIGH">High risk</option><option value="MEDIUM">Medium risk</option><option value="LOW">Low risk</option></select>
   <select value={district} onChange={e=>setDistrict(e.target.value)}><option value="ALL">All districts</option>{districts.map(d=><option key={d}>{d}</option>)}</select>
   <select value={sort} onChange={e=>setSort(e.target.value)}>{Object.entries(SORTS).map(([k,[l]])=><option key={k} value={k}>{l}</option>)}</select>
   <label className="check"><input type="checkbox" checked={overdueOnly} onChange={e=>setOverdueOnly(e.target.checked)}/> Overdue only</label>
   <label className="check"><input type="checkbox" checked={group} onChange={e=>setGroup(e.target.checked)}/> Group by school</label>
  </div>
  {err&&<div className="error">{err}</div>}
  <div className="queue">{groups.map(([name,items])=><div key={name||'all'}>{name&&<div className="group-head">{name}<em>{items.length}</em></div>}{items.map(card)}</div>)}
   {!list.length&&<div className="empty">{rows.length?'Nothing matches these filters.':'No complaints yet.'}</div>}</div>
  {list.length>shown&&<div className="more"><button className="btn" onClick={()=>setShown(s=>s+PAGE)}>Show more ({list.length-shown} remaining)</button></div>}
 </>;
}

/* ---------- Audit history (admin) ---------- */
const CATS=[['ALL','All activity'],['COMPLAINT','Complaints'],['TEACHER','Teacher accounts'],['PROJECT','Projects']];
const SENTENCE={
 REPORT_SUBMITTED:'submitted a complaint',REPORT_EVIDENCE_ADDED:'added follow-up evidence to a complaint',ADMIN_VERIFIED:'verified a complaint',ADMIN_REJECTED:'rejected a complaint',
 ADMIN_NEEDS_MORE_EVIDENCE:'asked for more evidence on a complaint',REPORT_RESOLVED:'marked a complaint resolved',
 TEACHER_APPROVED:'approved a teacher account',TEACHER_REJECTED:'rejected a teacher account',
 PROJECT_CREATED:'created a project record',PROJECT_UPDATED:'updated a project record',
 PROJECT_EVIDENCE_SUBMITTED:'submitted project evidence',PROJECT_INVESTIGATED:'recorded a project investigation',
 PROJECT_EVIDENCE_APPROVED:'approved project evidence',PROJECT_EVIDENCE_REJECTED:'rejected project evidence',
 PROJECT_EVIDENCE_NEEDS_MORE_EVIDENCE:'requested more project evidence',
 PROJECT_VERIFICATION_APPROVED:'independently approved a project',PROJECT_VERIFICATION_DISPUTED:'disputed a project verification',
 PROJECT_VERIFICATION_NEEDS_MORE_EVIDENCE:'requested more evidence for a project'
};
const sentence=a=>SENTENCE[a]||a.replaceAll('_',' ').toLowerCase();
function dayLabel(d){
 const x=new Date(d),t=new Date(),y=new Date();y.setDate(t.getDate()-1);
 const same=(a,b)=>a.toDateString()===b.toDateString();
 return same(x,t)?'Today':same(x,y)?'Yesterday':x.toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
}

export function Audit(){
 const[data,setData]=useState({rows:[],total:0,page:1,pages:1,counts:{},actions:[]}),[err,setErr]=useState(''),
  [cat,setCat]=useState('ALL'),[action,setAction]=useState(''),[q,setQ]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[page,setPage]=useState(1),[qd,setQd]=useState('');
 useEffect(()=>{const t=setTimeout(()=>setQd(q),300);return()=>clearTimeout(t)},[q]);
 useEffect(()=>{setPage(1)},[cat,action,qd,from,to]);
 useEffect(()=>{
  const p=new URLSearchParams({page,pageSize:25});
  if(cat!=='ALL')p.set('category',cat);if(action)p.set('action',action);if(qd.trim())p.set('q',qd.trim());if(from)p.set('from',from);if(to)p.set('to',to);
  api('/admin/audit-logs?'+p).then(d=>{setData(d);setErr('')}).catch(e=>setErr(e.message));
 },[cat,action,qd,from,to,page]);
 const days=useMemo(()=>{const m=new Map();for(const r of data.rows){const k=dayLabel(r.createdAt);(m.get(k)||m.set(k,[]).get(k)).push(r)}return[...m.entries()]},[data.rows]);
 const clear=()=>{setCat('ALL');setAction('');setQ('');setFrom('');setTo('')};
 const filtered=cat!=='ALL'||action||q||from||to;
 return <><Header title="Audit history" sub="Every recorded action, newest first. Student identities are never shown."/>
  <div className="tabs">{CATS.map(([k,l])=><button key={k} className={`tab${cat===k?' active':''}`} onClick={()=>{setCat(k);setAction('')}}>{l}<em>{data.counts?.[k]??0}</em></button>)}</div>
  <div className="toolbar">
   <div className="search-box"><Search size={15}/><input placeholder="Search school, actor, district or ID" value={q} onChange={e=>setQ(e.target.value)}/></div>
   <select value={action} onChange={e=>setAction(e.target.value)}><option value="">Any action</option>{(data.actions||[]).filter(a=>cat==='ALL'||(cat==='TEACHER'?a.startsWith('TEACHER_'):cat==='PROJECT'?a.startsWith('PROJECT_'):!a.startsWith('TEACHER_')&&!a.startsWith('PROJECT_'))).map(a=><option key={a} value={a}>{sentence(a)}</option>)}</select>
   <label className="check">From <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
   <label className="check">To <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
   {filtered&&<button className="btn" onClick={clear}>Clear filters</button>}
  </div>
  {err&&<div className="error">{err}</div>}
  <div className="timeline">
   {days.map(([day,items])=><section key={day}><div className="group-head">{day}<em>{items.length}</em></div>
    {items.map(x=><div className={`tl-row ${x.category.toLowerCase()}`} key={x.id}>
     <span className="tl-dot"/>
     <div className="tl-body"><div><b>{x.actorName}</b>{x.actorRole==='ADMIN'&&<span className="pill">Admin</span>} {sentence(x.action)}{x.schoolName&&<> at <b>{x.schoolName}</b></>}</div>
      <small>{x.entityType} · <code>{x.entityId.slice(0,8)}</code>{x.district?` · ${x.district}`:''}</small></div>
     <small className="tl-time">{new Date(x.createdAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small>
    </div>)}
   </section>)}
   {!data.rows.length&&<div className="empty">{filtered?'No audit entries match these filters.':'No activity recorded yet.'}</div>}
  </div>
  {data.pages>1&&<div className="more"><button className="btn" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>← Newer</button><span className="pageinfo">Page {data.page} of {data.pages} · {data.total} entries</span><button className="btn" disabled={page>=data.pages} onClick={()=>setPage(p=>p+1)}>Older →</button></div>}
 </>;
}
