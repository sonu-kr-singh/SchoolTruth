import {Router} from "express";
import {prisma} from "../server.js";
import {auth,allow} from "../middleware/auth.js";
const router=Router();

router.get("/public/districts",async(req,res,next)=>{try{
 const districts=["Angul","Balangir","Balasore","Bargarh","Bhadrak","Boudh","Cuttack","Deogarh","Dhenkanal","Gajapati","Ganjam","Jagatsinghpur","Jajpur","Jharsuguda","Kalahandi","Kandhamal","Kendrapara","Keonjhar","Khordha","Koraput","Malkangiri","Mayurbhanj","Nabarangpur","Nuapada","Puri","Rayagada","Sambalpur","Subarnapur","Sundargarh","Nayagarh"];
 const output=await Promise.all(districts.map(async district=>{
  const schools=await prisma.school.count({where:{district:{equals:district},managementType:"GOVERNMENT"}});
  const projects=await prisma.governmentProject.findMany({where:{school:{district:{equals:district}}},include:{aiAnalysis:true}});
  const reports=await prisma.report.findMany({where:{school:{district:{equals:district}}},select:{status:true}});
  return {district,schoolCount:schools,projectCount:projects.length,flaggedProjectCount:projects.filter(p=>(p.aiAnalysis?.riskScore||0)>=.3).length,verifiedReports:reports.filter(r=>r.status==="VERIFIED").length};
 }));
 res.json(output);
}catch(e){next(e)}});
router.get("/public",async(req,res,next)=>{try{
 const where={managementType:"GOVERNMENT",...(req.query.district?{district:{contains:String(req.query.district)}}:{})};
 const schools=await prisma.school.findMany({where,select:{id:true,name:true,udiseCode:true,district:true,block:true,village:true},orderBy:[{district:"asc"},{name:"asc"}],take:100000});
 res.json(schools);
}catch(e){next(e)}});

// Public school search used on the sign-up forms (no login yet). Returns minimal fields only.
router.get("/lookup",async(req,res,next)=>{try{
 const q=String(req.query.q||"").trim();
 if(q.length<2)return res.json([]);
 res.json(await prisma.school.findMany({where:{OR:[{name:{contains:q}},{udiseCode:{contains:q}},{district:{contains:q}},{block:{contains:q}}]},select:{id:true,name:true,udiseCode:true,district:true,block:true},orderBy:{name:"asc"},take:20}));
}catch(e){next(e)}});

router.get("/",auth,async(req,res,next)=>{try{
 const schools=await prisma.school.findMany({where:req.query.district?{district:{contains:String(req.query.district)}}:{},include:{infrastructure:true,_count:{select:{reports:true}}},orderBy:{name:"asc"}});
 res.json(schools);
}catch(e){next(e)}});

router.post("/bulk-import",auth,allow("ADMIN"),async(req,res,next)=>{try{
 const rows=Array.isArray(req.body.schools)?req.body.schools:[];
 if(!rows.length||rows.length>5000)return res.status(400).json({error:"Provide 1 to 5000 school records in the schools array"});
 const valid=rows.filter(x=>x&&String(x.name||"").trim()&&String(x.udiseCode||"").trim()&&String(x.district||"").trim()&&String(x.block||"").trim()&&["GOVERNMENT","UNVERIFIED"].includes(String(x.managementType||"").trim().toUpperCase()));
 if(!valid.length)return res.status(400).json({error:"No valid school records found. Each record needs name, udiseCode, district, block and managementType=GOVERNMENT or UNVERIFIED. Village is optional when the source does not provide it."});
 let created=0,updated=0,skipped=rows.length-valid.length;
 for(const x of valid){
  const data={name:String(x.name).trim(),district:String(x.district).trim(),managementType:String(x.managementType).trim().toUpperCase(),block:String(x.block).trim(),village:String(x.village||"").trim(),state:"Odisha",latitude:x.latitude==null||x.latitude===""?null:Number(x.latitude),longitude:x.longitude==null||x.longitude===""?null:Number(x.longitude)};
  const existing=await prisma.school.findUnique({where:{udiseCode:String(x.udiseCode).trim()}});
  if(existing){await prisma.school.update({where:{udiseCode:String(x.udiseCode).trim()},data});updated++;}
  else{await prisma.school.create({data:{...data,udiseCode:String(x.udiseCode).trim()}});created++;}
 }
 res.status(200).json({created,updated,skipped,total:rows.length,note:"GOVERNMENT and UNVERIFIED classifications are preserved. Unverified records are visible to authorised users but excluded from public government-school totals until validated."});
}catch(e){next(e)}});

router.get("/:id",auth,async(req,res,next)=>{try{
 const school=await prisma.school.findUnique({where:{id:req.params.id},include:{infrastructure:true,_count:{select:{reports:true}}}});
 if(!school)return res.status(404).json({error:"School not found"});
 res.json(school);
}catch(e){next(e)}});
router.post("/",auth,allow("ADMIN"),async(req,res,next)=>{try{
 const {name,udiseCode,district,block,village,latitude,longitude,managementType}=req.body;
 const school=await prisma.school.create({data:{name,udiseCode,district,block,village,state:"Odisha",managementType:managementType||"UNVERIFIED",latitude,longitude}});
 res.status(201).json(school);
}catch(e){next(e)}});
router.get("/:id/history",auth,async(req,res,next)=>{try{
 const rows=await prisma.infrastructureHistory.findMany({where:{infrastructure:{schoolId:req.params.id}},include:{infrastructure:true},orderBy:{changedAt:"desc"}});
 res.json(rows);
}catch(e){next(e)}});
export default router;
