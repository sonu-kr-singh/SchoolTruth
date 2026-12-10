import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { ensureAdmin } from "../src/bootstrapAdmin.js";

// Provisions the fixed administrator from backend/.env. (The API also does this on every start.)
// Students sign up themselves; teachers sign up and are verified by the administrator.
const prisma = new PrismaClient();
ensureAdmin(prisma)
  .then((email) => console.log(`Administrator account ready: ${email}\nNo sample schools, students, teachers or cases are created.`))
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
