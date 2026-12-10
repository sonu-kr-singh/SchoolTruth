// Turns raw OCR text from a sanction order, work order, bill or utilisation certificate into
// suggested project-form values. Every value keeps the line it was read from and a confidence of
// "high" (label and a clearly marked amount on the same line) or "check" (weaker match).
// These are suggestions only: the admin confirms each one, and observed progress is never read
// from a document because it must come from independent field evidence.

const MONTHS={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12};

export function cleanText(raw){
  return String(raw||"")
    .replace(/\r/g,"")
    .replace(/[ \t]+/g," ")
    .replace(/(?<=[\d,.])[Oo](?=[\d,.])/g,"0")   // 5O0000 and 5,O0,000 -> zeros
    .replace(/(?<=\d)[Oo](?=\b)/g,"0")
    .replace(/[ ]{2,}/g," ");
}

// Amount with optional currency marker and optional lakh/crore unit.
const AMOUNT_RE=/(rs\.?|inr|₹|rupees)?\s*:?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(lakhs?|lacs?|crores?|cr\b)?\s*(?:\/-|only)?/i;
function readAmount(s){
  const re=new RegExp(AMOUNT_RE.source,"gi"); let m;
  while((m=re.exec(s))){
    let n=parseFloat(m[2].replace(/,/g,"")); if(!Number.isFinite(n)||n<=0) continue;
    const unit=(m[3]||"").toLowerCase();
    if(unit.startsWith("lakh")||unit.startsWith("lac")) n*=1e5; else if(unit.startsWith("cr")) n*=1e7;
    const marked=!!(m[1]||m[3]||/\/-/.test(m[0]));
    if(!marked&&n<1000) continue;                                   // a bare small number: index, count
    if(!marked&&Number.isInteger(n)&&n>=1900&&n<=2100) continue;    // a bare year
    return {value:Math.round(n*100)/100,marked};
  }
  return null;
}

function iso(y,m,d){
  y=Number(y);m=Number(m);d=Number(d);
  if(y<100) y+=2000;
  if(y<2000||y>2100||m<1||m>12||d<1||d>31) return null;
  const dt=new Date(Date.UTC(y,m-1,d));
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d) return null;
  return `${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
}
const mon=w=>MONTHS[w.toLowerCase().slice(0,4)]||MONTHS[w.toLowerCase().slice(0,3)]||null;
export function readDate(s){
  let m=/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})/.exec(s);     // dd/mm/yyyy (Indian order)
  if(m) return iso(m[3],m[2],m[1]);
  m=/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})[,.]?\s+(\d{4})/.exec(s);    // 31 March 2027
  if(m&&mon(m[2])) return iso(m[3],mon(m[2]),m[1]);
  m=/([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(s);       // March 31, 2027
  if(m&&mon(m[1])) return iso(m[3],mon(m[1]),m[2]);
  return null;
}

const LABELS={
  sanctionedAmount:{re:/sanction(?:ed)?(?:\s+(?:amount|cost|fund|sum|estimate))?|approved\s+(?:amount|cost|estimate)|estimated\s+cost|administrative\s+approval|admin\.?\s+approval/i,not:/releas|expend|spent|utili[sz]/i},
  releasedAmount:{re:/(?:amount|fund|installment|instalment|grant)?\s*releas(?:ed|e)(?:\s+(?:amount|fund|so\s+far))?|1st\s+instal+ment|first\s+instal+ment/i,not:null},
  reportedExpenditure:{re:/expenditure|amount\s+spent|total\s+spent|spent|utili[sz](?:ed|ation)(?:\s+amount)?|bill\s+amount|payment\s+made|paid\s+to\s+date/i,not:null},
};

// Find the first line matching a label and read an amount after it (same line, else the next line).
function findAmount(lines,spec){
  for(let i=0;i<lines.length;i++){
    const line=lines[i]; const m=spec.re.exec(line);
    if(!m||(spec.not&&spec.not.test(line))) continue;
    const after=line.slice(m.index+m[0].length);
    let a=readAmount(after.replace(/^[^0-9₹a-z]*/i,""));
    if(a) return {value:a.value,source:line.trim(),confidence:a.marked?"high":"check"};
    const next=lines[i+1];
    if(next&&/^\s*(?:rs\.?|inr|₹|rupees)?\s*:?\s*[0-9]/i.test(next)){
      a=readAmount(next);
      if(a) return {value:a.value,source:`${line.trim()} ${next.trim()}`,confidence:"check"};
    }
  }
  return null;
}

function findAfterLabel(lines,re,reader){
  for(let i=0;i<lines.length;i++){
    const m=re.exec(lines[i]); if(!m) continue;
    const rest=lines[i].slice(m.index+m[0].length);
    let v=reader(rest);
    if(v) return {value:v,source:lines[i].trim()};
    if(lines[i+1]){v=reader(lines[i+1]); if(v) return {value:v,source:`${lines[i].trim()} ${lines[i+1].trim()}`}}
  }
  return null;
}

const CATEGORY_WORDS=[
  ["TOILET",/toilet|latrine|sanitation|urinal/i],["DRINKING_WATER",/drinking\s*water|water\s*(?:supply|tank|purifier)|tap|borewell|tube\s*well/i],
  ["LIBRARY",/librar/i],["COMPUTER_LAB",/computer|\bict\b|\blab\b|laboratory/i],["PLAYGROUND",/play\s*ground|sports|\bground\b/i],
  ["BOUNDARY_WALL",/boundary|compound\s*wall|fenc/i],["ELECTRICITY",/electri|wiring|solar|\bfans?\b/i],
  ["CLASSROOM",/class\s*room|additional\s*room|school\s*building|building/i],
];

export async function parseDocument(raw,prisma){
  const text=cleanText(raw), lines=text.split("\n").map(l=>l.trim()).filter(Boolean);
  const fields={};

  for(const k of Object.keys(LABELS)){const r=findAmount(lines,LABELS[k]); if(r) fields[k]=r}

  // Reported progress: "Progress: 50 %", "50% completed", "physical progress 35.5%".
  const pm=/(?:progress|completion|completed|work\s+done)[^0-9\n]{0,30}(\d{1,3}(?:\.\d+)?)\s*%/i.exec(text)||/(\d{1,3}(?:\.\d+)?)\s*%\s*(?:work\s+)?(?:complete|completed|progress|done)/i.exec(text);
  if(pm&&Number(pm[1])<=100){
    const line=lines.find(l=>l.includes(pm[1])&&/%/.test(l))||pm[0];
    fields.reportedProgress={value:Number(pm[1]),source:line,confidence:"high"};
  }

  const due=findAfterLabel(lines,/(?:expected\s+)?(?:date\s+of\s+)?completion(?:\s+date)?|due\s+date|complete\s+(?:the\s+work\s+)?by|target\s+date|work\s+to\s+be\s+completed\s+by/i,readDate);
  if(due) fields.dueDate={...due,confidence:"high"};

  const contractor=findAfterLabel(lines,/(?:name\s+of\s+(?:the\s+)?)?(?:contractor|executing\s+agency|agency|executed\s+by|firm|vendor|awarded\s+to)\s*[:\-–]\s*/i,
    s=>{const v=s.replace(/\s{2,}.*$/,"").replace(/[.,;:\-–\s]+$/,"").trim(); return v.length>=3&&v.length<=80&&!/^\d+$/.test(v)?v:null});
  if(contractor) fields.contractorName={...contractor,confidence:"check"};

  const title=findAfterLabel(lines,/(?:name\s+of\s+(?:the\s+)?(?:work|project)|project\s+(?:title|name)|work\s+name|sub(?:ject)?)\s*[:\-–]\s*/i,
    s=>{const v=s.replace(/[.\s]+$/,"").trim(); return v.length>=5&&v.length<=140?v:null});
  const ref=findAfterLabel(lines,/(?:order|memo|letter|reference|ref|file)\s*(?:no\.?|number|#)\s*[:\-–.]?\s*/i,s=>{const m=/^([A-Za-z0-9][A-Za-z0-9\/\-._]{2,40})/.exec(s.trim());return m?m[1].replace(/[.\-_/]+$/,""):null});
  if(title){
    fields.title={...title,confidence:"check"};
    fields.description={value:ref?`${title.value} (Source reference: ${ref.value})`:title.value,source:title.source,confidence:"check"};
    const cat=CATEGORY_WORDS.find(([,re])=>re.test(title.value));
    if(cat) fields.category={value:cat[0],source:title.source,confidence:"check"};
  }

  // School: only an exact UDISE code match is trusted (11 digits).
  let school=null;
  if(prisma){
    const codes=[...new Set((text.match(/\b\d{11}\b/g)||[]))];
    if(codes.length){
      const found=await prisma.school.findMany({where:{udiseCode:{in:codes}},select:{id:true,name:true,district:true,udiseCode:true}});
      if(found.length===1) school=found[0];
    }
  }
  return {fields,school,detected:Object.keys(fields).length+(school?1:0)};
}
