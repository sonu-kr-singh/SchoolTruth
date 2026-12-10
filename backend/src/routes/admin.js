import { Router } from "express";
import { prisma } from "../server.js";
import { auth, allow } from "../middleware/auth.js";
import { anonReports, anonAudit } from "../anonymity.js";
import { slaFor } from "../sla.js";
import { scoreReport } from "./reports.js";
import { analyze as analyzeProject } from "./projects.js";

const router = Router();
router.use(auth, allow("ADMIN"));

router.get("/dashboard", async (req, res, next) => {
  try {
    const [schools, reports, pending, verified, resolved, alerts] = await Promise.all([
      prisma.school.count(),
      prisma.report.count(),
      prisma.report.count({
        where: {
          status: {
            in: [
              "SUBMITTED",
              "AI_ANALYZED",
              "PENDING_REVIEW",
              "PENDING_ADMIN_REVIEW",
              "NEEDS_MORE_EVIDENCE"
            ]
          }
        }
      }),
      prisma.report.count({ where: { status: "VERIFIED" } }),
      prisma.report.count({ where: { status: "RESOLVED" } }),
      prisma.aiAnalysis.count({ where: { anomalyScore: { gte: 0.4 } } })
    ]);

    const byDistrict = await prisma.school.findMany({
      select: { district: true, reports: { select: { status: true } } }
    });
    const districts = {};
    for (const s of byDistrict) {
      districts[s.district] ??= { schools: 0, reports: 0 };
      districts[s.district].schools++;
      districts[s.district].reports += s.reports.length;
    }

    const open = await prisma.report.findMany({
      where: {
        status: {
          in: [
            "SUBMITTED",
            "AI_ANALYZED",
            "PENDING_REVIEW",
            "PENDING_ADMIN_REVIEW",
            "NEEDS_MORE_EVIDENCE",
            "VERIFIED"
          ]
        }
      },
      include: { aiAnalysis: true, verifications: { orderBy: { verifiedAt: "desc" }, take: 1 } }
    });

    const sla = open.map((r) => slaFor(r)).filter(Boolean);
    const overdue = sla.filter((x) => x.state === "OVERDUE").length;
    const dueSoon = sla.filter((x) => x.state === "DUE_SOON").length;

    res.json({ schools, reports, pending, verified, resolved, alerts, districts, overdue, dueSoon });
  } catch (e) {
    next(e);
  }
});

router.get("/anomalies", async (req, res, next) => {
  try {
    const rows = await prisma.report.findMany({
      where: { aiAnalysis: { anomalyScore: { gte: 0.4 } } },
      include: {
        school: true,
        user: { select: { name: true, role: true } },
        infrastructure: true,
        aiAnalysis: true,
        evidence: true
      },
      orderBy: { createdAt: "desc" }
    });
    res.json(anonReports(rows, req.user.id));
  } catch (e) {
    next(e);
  }
});

// Recalculate AI risk scores for existing reports and projects (useful after seed/import or rule updates).
router.post("/risk-rescan", async (req, res, next) => {
  try {
    const [reports, projects] = await Promise.all([
      prisma.report.findMany({ select: { id: true } }),
      prisma.governmentProject.findMany({ select: { id: true } })
    ]);

    for (const r of reports) await scoreReport(r.id);
    for (const p of projects) await analyzeProject(p.id);

    res.json({
      rescannedReports: reports.length,
      rescannedProjects: projects.length
    });
  } catch (e) {
    next(e);
  }
});

// Audit history: filterable, grouped-by-day friendly, paginated.
// Query: category=COMPLAINT|TEACHER|PROJECT, action, schoolId, q, from, to (YYYY-MM-DD), page, pageSize
const CATEGORY = (a) =>
  a.startsWith("TEACHER_") ? "TEACHER" : a.startsWith("PROJECT_") ? "PROJECT" : "COMPLAINT";

router.get("/audit-logs", async (req, res, next) => {
  try {
    const { category, action, schoolId, q, from, to } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(5, parseInt(req.query.pageSize) || 25));

    let rows = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 });
    rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const counts = { ALL: rows.length, COMPLAINT: 0, TEACHER: 0, PROJECT: 0 };
    for (const r of rows) counts[CATEGORY(r.action)]++;
    const actions = [...new Set(rows.map((r) => r.action))].sort();

    const fromD = from ? new Date(from + "T00:00:00") : null;
    const toD = to ? new Date(to + "T23:59:59.999") : null;

    rows = rows.filter(
      (r) =>
        (!category || category === "ALL" || CATEGORY(r.action) === category) &&
        (!action || r.action === action) &&
        (!schoolId || r.schoolId === schoolId) &&
        (!fromD || new Date(r.createdAt) >= fromD) &&
        (!toD || new Date(r.createdAt) <= toD)
    );

    // Enrich only what is needed for the page, then apply the text search on the enriched text.
    const needText = String(q || "").trim().toLowerCase();
    const enrich = async (list) => {
      const sIds = [...new Set(list.map((r) => r.schoolId).filter(Boolean))];
      const schools = sIds.length ? await prisma.school.findMany({ where: { id: { in: sIds } } }) : [];
      const sMap = new Map(schools.map((x) => [x.id, x]));

      const aIds = [...new Set(list.map((r) => r.actorId).filter(Boolean))];
      const actors = aIds.length
        ? await prisma.user.findMany({ where: { id: { in: aIds } }, select: { id: true, name: true, role: true } })
        : [];
      const aMap = new Map(actors.map((x) => [x.id, x]));

      const anon = await anonAudit(list);
      return anon.map((r, i) => {
        const a = aMap.get(list[i].actorId);
        const sc = sMap.get(r.schoolId);
        return {
          ...r,
          category: CATEGORY(r.action),
          schoolName: sc?.name || null,
          district: sc?.district || null,
          // students stay anonymous; admins/teachers are shown by name and role
          actorName: r.actorId === "anonymous" ? "Anonymous student" : a?.name || "Unknown",
          actorRole: r.actorId === "anonymous" ? "STUDENT" : a?.role || null
        };
      });
    };

    let total, pageRows;
    if (needText) {
      const all = await enrich(rows);
      const hit = all.filter((r) =>
        `${r.action} ${r.entityType} ${r.entityId} ${r.schoolName || ""} ${r.district || ""} ${r.actorName}`
          .toLowerCase()
          .includes(needText)
      );
      total = hit.length;
      pageRows = hit.slice((page - 1) * pageSize, page * pageSize);
    } else {
      total = rows.length;
      pageRows = await enrich(rows.slice((page - 1) * pageSize, page * pageSize));
    }

    res.json({ rows: pageRows, total, page, pages: Math.max(1, Math.ceil(total / pageSize)), counts, actions });
  } catch (e) {
    next(e);
  }
});

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  employeeId: true,
  createdAt: true,
  reviewedAt: true,
  reviewNote: true,
  school: { select: { id: true, name: true, udiseCode: true, district: true, block: true } }
};

// Teacher verification queue: ?status=PENDING|APPROVED|REJECTED|ALL
router.get("/teachers", async (req, res, next) => {
  try {
    const st = String(req.query.status || "PENDING").toUpperCase();
    const where = { role: "TEACHER", ...(st === "ALL" ? {} : { status: st }) };
    res.json(await prisma.user.findMany({ where, select: userSelect, orderBy: { createdAt: "desc" } }));
  } catch (e) {
    next(e);
  }
});

async function decide(req, res, next, status) {
  try {
    const t = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!t || t.role !== "TEACHER") return res.status(404).json({ error: "Teacher not found" });
    const note = String(req.body?.reason || "").trim().slice(0, 300) || null;
    const u = await prisma.user.update({
      where: { id: t.id },
      data: {
        status,
        reviewedAt: new Date(),
        reviewedById: req.user.id,
        reviewNote: status === "REJECTED" ? note : null
      },
      select: userSelect
    });
    await prisma.auditLog.create({
      data: {
        schoolId: t.schoolId,
        actorId: req.user.id,
        action: status === "APPROVED" ? "TEACHER_APPROVED" : "TEACHER_REJECTED",
        entityType: "USER",
        entityId: t.id
      }
    });
    res.json(u);
  } catch (e) {
    next(e);
  }
}

router.post("/teachers/:id/approve", (req, res, next) => decide(req, res, next, "APPROVED"));
router.post("/teachers/:id/reject", (req, res, next) => decide(req, res, next, "REJECTED"));

router.get("/students", async (req, res, next) => {
  try {
    res.json(
      await prisma.user.findMany({ where: { role: "STUDENT" }, select: userSelect, orderBy: { createdAt: "desc" } })
    );
  } catch (e) {
    next(e);
  }
});

router.get("/pending-count", async (req, res, next) => {
  try {
    res.json({ teachers: await prisma.user.count({ where: { role: "TEACHER", status: "PENDING" } }) });
  } catch (e) {
    next(e);
  }
});

export default router;