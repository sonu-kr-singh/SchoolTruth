import bcrypt from "bcryptjs";

// The administrator login is fixed: it comes from ADMIN_EMAIL / ADMIN_PASSWORD in backend/.env
// and is re-synced every time the API starts. There is no public way to create an admin.
export async function ensureAdmin(prisma) {
  const name = (process.env.ADMIN_NAME || "Administrator").trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 12 characters) in backend/.env. This is the fixed administrator login.");
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "ADMIN") {
    throw new Error(`ADMIN_EMAIL ${email} already belongs to a ${existing.role} account. Choose a different administrator email.`);
  }
  if (!existing) {
    await prisma.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 12), role: "ADMIN", status: "APPROVED" } });
  } else {
    const same = await bcrypt.compare(password, existing.passwordHash);
    await prisma.user.update({ where: { email }, data: { name, status: "APPROVED", ...(same ? {} : { passwordHash: await bcrypt.hash(password, 12) }) } });
  }
  // Any admin row with a different email (e.g. after changing ADMIN_EMAIL) is disabled.
  await prisma.user.updateMany({ where: { role: "ADMIN", email: { not: email } }, data: { status: "REJECTED" } });
  return email;
}
