import {Router} from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import {prisma} from "../server.js";
import {auth} from "../middleware/auth.js";
const router=Router();
const secret=()=>process.env.JWT_SECRET||"dev-secret-change-me";
const pub=u=>({id:u.id,name:u.name,email:u.email,role:u.role,schoolId:u.schoolId,status:u.status});
const NAME={STUDENT:{a:"a student",n:"student"},TEACHER:{a:"a teacher",n:"teacher"},ADMIN:{a:"an administrator",n:"administrator"}};
const strict=rateLimit({windowMs:15*60_000,max:40,standardHeaders:true,legacyHeaders:false,message:{error:"Too many attempts. Please try again in a few minutes."}});

// Login for all three sections. `role` is the section the person is signing in to; it must match the account.
router.post("/login",strict,async(req,res,next)=>{
 try{
  const email=String(req.body.email||"").trim().toLowerCase(),password=String(req.body.password||""),role=req.body.role;
  if(!email||!password) return res.status(400).json({error:"Email and password required"});
  const user=await prisma.user.findUnique({where:{email}});
  if(!user||!(await bcrypt.compare(password,user.passwordHash))) return res.status(401).json({error:"Invalid email or password"});
  if(role&&user.role!==role) return res.status(403).json({error:`This is not ${NAME[role]?.a||"a valid"} account. Use the ${NAME[user.role].n} sign-in section.`,code:"WRONG_SECTION"});
  if(user.status==="PENDING") return res.status(403).json({error:"Your teacher account is awaiting verification by the administrator. You can sign in once it is approved.",code:"PENDING"});
  if(user.status!=="APPROVED") return res.status(403).json({error:user.reviewNote?`Your account was not approved: ${user.reviewNote}`:"Your account was not approved or has been disabled. Contact the administrator.",code:"REJECTED"});
  const token=jwt.sign({id:user.id,role:user.role,schoolId:user.schoolId},secret(),{expiresIn:"8h"});
  res.json({token,user:pub(user)});
 }catch(e){next(e)}
});

router.get("/me",auth,async(req,res,next)=>{
 try{const user=await prisma.user.findUnique({where:{id:req.user.id}});res.json(pub(user))}catch(e){next(e)}
});

// Public sign-up. Students are active immediately; teachers stay PENDING until an admin approves them.
// ADMIN can never be created here.
router.post("/register",strict,async(req,res,next)=>{
 try{
  const name=String(req.body.name||"").trim(),email=String(req.body.email||"").trim().toLowerCase(),password=String(req.body.password||""),role=req.body.role,schoolId=req.body.schoolId,employeeId=String(req.body.employeeId||"").trim();
  if(!["STUDENT","TEACHER"].includes(role)) return res.status(400).json({error:"Choose student or teacher sign-up"});
  if(name.length<2) return res.status(400).json({error:"Enter your full name"});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({error:"Enter a valid email address"});
  if(password.length<10) return res.status(400).json({error:"Password must be at least 10 characters"});
  if(!schoolId) return res.status(400).json({error:"Select your school"});
  if(role==="TEACHER"&&employeeId.length<3) return res.status(400).json({error:"Teachers must provide an employee / service ID so the administrator can verify them"});
  const school=await prisma.school.findUnique({where:{id:schoolId}});
  if(!school) return res.status(400).json({error:"Selected school was not found"});
  if(await prisma.user.findUnique({where:{email}})) return res.status(409).json({error:"This email is already registered"});
  const user=await prisma.user.create({data:{name,email,passwordHash:await bcrypt.hash(password,12),role,schoolId,status:role==="TEACHER"?"PENDING":"APPROVED",employeeId:role==="TEACHER"?employeeId:null}});
  res.status(201).json({id:user.id,role:user.role,status:user.status,message:role==="TEACHER"?"Application submitted. The administrator must verify your account before you can sign in.":"Account created. You can sign in now."});
 }catch(e){next(e)}
});
export default router;
