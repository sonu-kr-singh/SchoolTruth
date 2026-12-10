import React,{createContext,useContext}from'react';
import{Link}from'react-router-dom';

// Base path of the signed-in section: /student, /teacher or /admin
export const BaseCtx=createContext('');
export const useBase=()=>useContext(BaseCtx);

export const ROLE_INFO={
 STUDENT:{label:'Student',path:'student',tagline:'Report what you see at your school.'},
 TEACHER:{label:'Teacher',path:'teacher',tagline:'Oversee your school and back up reports.'},
 ADMIN:{label:'Administrator',path:'admin',tagline:'Verify teachers, review evidence, investigate.'}
};

export function Header({title,sub,eyebrow}){return <div className="pagehead"><div><span className="eyebrow">{eyebrow||'SCHOOL INFRASTRUCTURE TRANSPARENCY'}</span><h1>{title}</h1><p>{sub}</p></div></div>}
export function Status({status}){return <span className={`status ${status?.toLowerCase()}`}>{(status||'SUBMITTED').replaceAll('_',' ')}</span>}
export function ReportTable({reports}){if(!reports.length)return <div className="empty">No reports yet. Submit an observation to get started.</div>;return <div className="table-wrap"><table><thead><tr><th>School / Facility</th><th>Observation</th><th>Submitted</th><th>Status</th><th>Next deadline</th></tr></thead><tbody>{reports.map(r=><tr key={r.id}><td><b>{r.school?.name||'School'}</b><small>{r.infrastructure?.facilityType||'Facility'}</small></td><td>{r.description}</td><td>{new Date(r.createdAt).toLocaleDateString()}</td><td><Status status={r.status}/></td><td>{r.sla?<SlaBadge sla={r.sla}/>:<small>—</small>}</td></tr>)}</tbody></table></div>}
export const isOpen=r=>!['VERIFIED','REJECTED','RESOLVED'].includes(r.status);
export function SectionLink({to,children,className='textlink'}){const base=useBase();return <Link className={className} to={`${base}${to}`}>{children}</Link>}

// Deadline badge for a complaint. `sla` comes from the API (null once a complaint is closed).
export function slaText(sla){
 if(!sla)return '';
 const h=Math.abs(sla.hoursLeft),t=h>=48?`${Math.round(h/24)}d`:h>=1?`${h}h`:'<1h';
 return sla.state==='OVERDUE'?`Overdue by ${t}`:`Due in ${t}`;
}
export function SlaBadge({sla,showLabel=true}){
 if(!sla)return null;
 return <span className={`sla ${sla.state.toLowerCase()}`} title={`${sla.label} due ${new Date(sla.dueAt).toLocaleString()}`}>{showLabel&&<>{sla.label} · </>}{slaText(sla)}</span>;
}
