// Student reporters are anonymous to teachers and administrators.
// The database still stores who filed a report (needed for the "my reports" view and for abuse
// controls such as the report-burst rule), but no API response sends a student's name, id or any
// other identifier to anyone except that student. Teachers and admins see "Anonymous student".
import {prisma} from "./server.js";

export const ANON_STUDENT={name:"Anonymous student",role:"STUDENT"};

// A report row loaded with `user:{select:{name,role}}`. Owners see their own report unchanged.
export function anonReport(report,viewerId){
  if(!report||report.user?.role!=="STUDENT"||report.userId===viewerId) return report;
  const {userId,user,...rest}=report; // drop userId and the real user object
  return {...rest,user:ANON_STUDENT};
}
export const anonReports=(rows,viewerId)=>rows.map(r=>anonReport(r,viewerId));

// A project loaded with evidence including `submittedBy:{select:{id,name,role}}`.
export function anonProject(project,viewerId){
  if(!project?.evidence) return project;
  return {...project,evidence:project.evidence.map(e=>{
    if(e.submittedBy?.role!=="STUDENT"||e.submittedBy.id===viewerId) return e;
    const {submittedById,submittedBy,...rest}=e;
    return {...rest,submittedBy:ANON_STUDENT};
  })};
}
export const anonProjects=(rows,viewerId)=>rows.map(p=>anonProject(p,viewerId));

// Audit rows whose actor is a student get a neutral actor instead of the student's id.
export async function anonAudit(rows){
  const ids=[...new Set(rows.map(r=>r.actorId).filter(Boolean))];
  if(!ids.length) return rows;
  const students=new Set((await prisma.user.findMany({where:{id:{in:ids},role:"STUDENT"},select:{id:true}})).map(u=>u.id));
  return rows.map(r=>students.has(r.actorId)?{...r,actorId:"anonymous"}:r);
}
