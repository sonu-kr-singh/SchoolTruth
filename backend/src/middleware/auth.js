import jwt from "jsonwebtoken";
import {prisma} from "../server.js";
// Role and status are re-read from the database on every request, so approving, rejecting
// or revoking an account takes effect immediately even for tokens that are still unexpired.
export async function auth(req,res,next){
  const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!token) return res.status(401).json({error:"Authentication required"});
  let payload;
  try { payload=jwt.verify(token,process.env.JWT_SECRET||"dev-secret-change-me"); }
  catch { return res.status(401).json({error:"Invalid or expired token"}); }
  try{
    const u=await prisma.user.findUnique({where:{id:payload.id},select:{id:true,role:true,schoolId:true,status:true}});
    if(!u) return res.status(401).json({error:"Account no longer exists"});
    if(u.status!=="APPROVED") return res.status(403).json({error:u.status==="PENDING"?"Your account is awaiting admin verification":"Your account is not active",code:u.status});
    req.user={id:u.id,role:u.role,schoolId:u.schoolId};
    next();
  }catch(e){next(e)}
}
export const allow=(...roles)=>(req,res,next)=>{
  if(!roles.includes(req.user?.role)) return res.status(403).json({error:"Insufficient permissions"});
  next();
};
