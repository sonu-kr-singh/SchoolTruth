// Deadlines (service-level targets) for complaints. Computed from existing data, nothing extra is stored,
// so no database migration is needed. Change the day counts below (or override with env vars) to suit your department.
const days=(name,def)=>{const n=Number(process.env[name]);return Number.isFinite(n)&&n>0?n:def};
export const SLA_DAYS={
 reviewHigh:days("SLA_REVIEW_HIGH_DAYS",3),     // new complaint, HIGH AI risk: admin decision due in 3 days
 reviewMedium:days("SLA_REVIEW_MEDIUM_DAYS",5),
 reviewLow:days("SLA_REVIEW_LOW_DAYS",7),
 evidence:days("SLA_EVIDENCE_DAYS",7),          // after "request evidence": reporter has 7 days to respond
 resolve:days("SLA_RESOLVE_DAYS",14)            // after "verified": issue should be resolved within 14 days
};
const DAY=86400000, SOON=DAY; // "due soon" = less than 24 hours left
const OPEN_REVIEW=["SUBMITTED","AI_ANALYZED","PENDING_REVIEW","PENDING_ADMIN_REVIEW"];

// Returns null for closed complaints (RESOLVED / REJECTED), otherwise {stage,label,dueAt,state,hoursLeft}
export function slaFor(r,now=Date.now()){
 const started=new Date(r.createdAt).getTime();
 const last=r.verifications?.[0]?.verifiedAt?new Date(r.verifications[0].verifiedAt).getTime():started;
 let stage,label,from,d;
 if(OPEN_REVIEW.includes(r.status)){
  const lvl=r.aiAnalysis?.riskLevel||"LOW";
  stage="REVIEW";label="Admin decision";from=started;d=lvl==="HIGH"?SLA_DAYS.reviewHigh:lvl==="MEDIUM"?SLA_DAYS.reviewMedium:SLA_DAYS.reviewLow;
 }else if(r.status==="NEEDS_MORE_EVIDENCE"){stage="EVIDENCE";label="Evidence from reporter";from=last;d=SLA_DAYS.evidence}
 else if(r.status==="VERIFIED"){stage="RESOLVE";label="Resolution";from=last;d=SLA_DAYS.resolve}
 else return null;
 const dueAt=new Date(from+d*DAY), left=dueAt.getTime()-now;
 return {stage,label,dueAt:dueAt.toISOString(),hoursLeft:Math.round(left/3600000),state:left<0?"OVERDUE":left<SOON?"DUE_SOON":"ON_TRACK"};
}
export const withSla=rows=>rows.map(r=>({...r,sla:slaFor(r)}));
