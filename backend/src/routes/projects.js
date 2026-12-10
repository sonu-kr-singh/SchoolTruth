import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { createHash } from "crypto";
import { createWorker } from "tesseract.js";
import { prisma } from "../server.js";
import { auth, allow } from "../middleware/auth.js";
import { anonProject, anonProjects } from "../anonymity.js";
import { parseDocument } from "../ocrParse.js";

const router = Router();
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
fs.mkdirSync(dir, { recursive: true });

const storage = multer.diskStorage({
  destination: dir,
  filename: (req, file, cb) =>
    cb(
      null,
      `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`
    )
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    cb(null, /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.mimetype))
});

const include = {
  school: true,
  milestones: true,
  evidence: {
    include: {
      submittedBy: { select: { id: true, name: true, role: true } },
      verifiedBy: { select: { id: true, name: true, role: true } }
    },
    orderBy: { createdAt: "desc" }
  },
  investigations: {
    include: { admin: { select: { name: true, email: true } } }
  },
  createdBy: { select: { id: true, name: true } },
  verifiedBy: { select: { id: true, name: true, role: true } }
};

const EVIDENCE_STAGES = ["BEFORE", "DURING", "AFTER"];
const normStage = (s) =>
  EVIDENCE_STAGES.includes(String(s || "").toUpperCase()) ? String(s).toUpperCase() : "DURING";

const projectEvidenceUpload = upload.fields([
  { name: "files", maxCount: 8 },
  { name: "file", maxCount: 1 }
]);

export async function analyze(projectId) {
  const p = await prisma.governmentProject.findUnique({
    where: { id: projectId },
    include: { milestones: true, evidence: true }
  });
  if (!p) return null;

  const signals = [];
  const expenditureRatio = p.sanctionedAmount > 0 ? p.reportedExpenditure / p.sanctionedAmount : 0;

  if (expenditureRatio > 1) {
    signals.push({
      code: "OVER_BUDGET",
      label: "Reported expenditure exceeds sanctioned funds",
      detail: `Reported expenditure is ₹${p.reportedExpenditure.toLocaleString("en-IN")} against ₹${p.sanctionedAmount.toLocaleString("en-IN")} sanctioned.`
    });
  }
  if (p.reportedProgress - p.observedProgress >= 20) {
    signals.push({
      code: "PROGRESS_GAP",
      label: "Reported vs observed progress gap",
      detail: `Reported progress is ${p.reportedProgress}%, while observed progress is ${p.observedProgress}%.`
    });
  }
  if (p.reportedProgress >= 90 && p.observedProgress < 70) {
    signals.push({
      code: "COMPLETION_MISMATCH",
      label: "Near-completion claim needs evidence",
      detail: "Project is reported nearly complete, but observed progress remains below 70%."
    });
  }
  if (p.reportedExpenditure >= p.sanctionedAmount * 0.75 && p.observedProgress < 50) {
    signals.push({
      code: "SPEND_PROGRESS",
      label: "High expenditure with low observed progress",
      detail: "At least 75% of sanctioned funds are reported spent while observed progress is below 50%."
    });
  }
  if (p.evidence.length === 0 && p.reportedProgress >= 25) {
    signals.push({
      code: "MISSING_EVIDENCE",
      label: "No ground evidence attached",
      detail: "Progress has been reported but no ground evidence has been submitted."
    });
  }

  const hashes = p.evidence.map((e) => e.imageHash).filter(Boolean);
  if (new Set(hashes).size < hashes.length) {
    signals.push({
      code: "DUPLICATE_EVIDENCE",
      label: "Repeated evidence hash",
      detail: "A duplicate image hash exists within this project evidence set."
    });
  }

  const score = Math.min(
    1,
    signals.reduce(
      (n, s) =>
        n +
        ({
          OVER_BUDGET: 0.35,
          PROGRESS_GAP: 0.3,
          COMPLETION_MISMATCH: 0.2,
          SPEND_PROGRESS: 0.25,
          MISSING_EVIDENCE: 0.1,
          DUPLICATE_EVIDENCE: 0.2
        }[s.code] || 0),
      0
    )
  );

  const riskLevel = score >= 0.6 ? "HIGH" : score >= 0.3 ? "MEDIUM" : "LOW";
  const recommendedAction = signals.length
    ? "Admin should compare source documents, milestone records and dated ground evidence; arrange an independent site inspection where needed."
    : "No configured discrepancy rule triggered. Continue routine monitoring.";

  return prisma.projectAiAnalysis.upsert({
    where: { projectId },
    create: {
      projectId,
      riskScore: score,
      riskLevel,
      signals: JSON.stringify(signals),
      recommendedAction
    },
    update: {
      riskScore: score,
      riskLevel,
      signals: JSON.stringify(signals),
      recommendedAction
    }
  });
}

// Public verified Before / During / After comparisons (no login required, no personal identifiers).
router.get("/public/comparisons", async (req, res, next) => {
  try {
    const rows = await prisma.governmentProject.findMany({
      where: { evidence: { some: { verificationStatus: "APPROVED", fileUrl: { not: null } } } },
      include: {
        school: { select: { id: true, name: true, district: true, block: true, udiseCode: true } },
        evidence: {
          where: { verificationStatus: "APPROVED", fileUrl: { not: null } },
          select: {
            id: true,
            stage: true,
            description: true,
            fileUrl: true,
            capturedAt: true,
            createdAt: true,
            verifiedAt: true
          },
          orderBy: { createdAt: "asc" }
        }
      },
      orderBy: { updatedAt: "desc" },
      take: 50
    });

    const comparisons = rows.map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      description: p.description,
      sanctionedAmount: p.sanctionedAmount,
      reportedExpenditure: p.reportedExpenditure,
      reportedProgress: p.reportedProgress,
      observedProgress: p.observedProgress,
      status: p.status,
      verificationStatus: p.verificationStatus,
      verifiedAt: p.verifiedAt,
      school: p.school,
      evidence: p.evidence
    }));

    res.json(comparisons);
  } catch (e) {
    next(e);
  }
});

router.get("/", auth, async (req, res, next) => {
  try {
    const where = req.user.role === "ADMIN" ? {} : { schoolId: req.user.schoolId || "__none__" };
    const rows = await prisma.governmentProject.findMany({
      where,
      include: { ...include, aiAnalysis: true },
      orderBy: { updatedAt: "desc" }
    });
    res.json(anonProjects(rows, req.user.id)); // student evidence submitters stay anonymous
  } catch (e) {
    next(e);
  }
});

router.get("/:id", auth, async (req, res, next) => {
  try {
    const p = await prisma.governmentProject.findUnique({
      where: { id: req.params.id },
      include: { ...include, aiAnalysis: true }
    });
    if (!p) return res.status(404).json({ error: "Project not found" });
    if (req.user.role !== "ADMIN" && p.schoolId !== req.user.schoolId) {
      return res.status(403).json({ error: "Not allowed" });
    }
    res.json(anonProject(p, req.user.id));
  } catch (e) {
    next(e);
  }
});

router.post("/", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const {
      schoolId,
      title,
      category,
      description,
      contractorName,
      sanctionedAmount,
      releasedAmount,
      reportedExpenditure,
      reportedProgress,
      observedProgress,
      startDate,
      dueDate
    } = req.body;

    if (
      !schoolId ||
      !title ||
      !category ||
      !description ||
      !Number.isFinite(Number(sanctionedAmount)) ||
      Number(sanctionedAmount) <= 0
    ) {
      return res.status(400).json({
        error: "School, title, category, description and positive sanctioned amount are required"
      });
    }

    const p = await prisma.governmentProject.create({
      data: {
        schoolId,
        createdById: req.user.id,
        title,
        category,
        description,
        contractorName: contractorName || null,
        sanctionedAmount: Number(sanctionedAmount),
        releasedAmount: Number(releasedAmount || 0),
        reportedExpenditure: Number(reportedExpenditure || 0),
        reportedProgress: Number(reportedProgress || 0),
        observedProgress: Number(observedProgress || 0),
        startDate: startDate ? new Date(startDate) : null,
        dueDate: dueDate ? new Date(dueDate) : null
      }
    });

    await prisma.auditLog.create({
      data: {
        schoolId,
        actorId: req.user.id,
        action: "PROJECT_CREATED",
        entityType: "GovernmentProject",
        entityId: p.id
      }
    });

    const aiAnalysis = await analyze(p.id);
    res.status(201).json({ ...p, aiAnalysis });
  } catch (e) {
    next(e);
  }
});

router.patch("/:id", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const allowed = [
      "title",
      "category",
      "description",
      "contractorName",
      "sanctionedAmount",
      "releasedAmount",
      "reportedExpenditure",
      "reportedProgress",
      "observedProgress",
      "status",
      "startDate",
      "dueDate"
    ];
    const data = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        data[k] = [
          "sanctionedAmount",
          "releasedAmount",
          "reportedExpenditure",
          "reportedProgress",
          "observedProgress"
        ].includes(k)
          ? Number(req.body[k])
          : ["startDate", "dueDate"].includes(k)
            ? req.body[k]
              ? new Date(req.body[k])
              : null
            : req.body[k];
      }
    }

    const p = await prisma.governmentProject.update({
      where: { id: req.params.id },
      data
    });

    await analyze(p.id);
    await prisma.auditLog.create({
      data: {
        schoolId: p.schoolId,
        actorId: req.user.id,
        action: "PROJECT_UPDATED",
        entityType: "GovernmentProject",
        entityId: p.id
      }
    });

    res.json(
      anonProject(
        await prisma.governmentProject.findUnique({
          where: { id: p.id },
          include: { ...include, aiAnalysis: true }
        }),
        req.user.id
      )
    );
  } catch (e) {
    next(e);
  }
});

router.post("/:id/evidence", auth, projectEvidenceUpload, async (req, res, next) => {
  try {
    const p = await prisma.governmentProject.findUnique({ where: { id: req.params.id } });
    if (!p) return res.status(404).json({ error: "Project not found" });
    if (req.user.role !== "ADMIN" && p.schoolId !== req.user.schoolId) {
      return res.status(403).json({ error: "You can submit evidence only for your school" });
    }
    if (!req.body.description || req.body.description.trim().length < 8) {
      return res.status(400).json({ error: "Evidence description must be at least 8 characters" });
    }

    const files = [...(req.files?.files || []), ...(req.files?.file || [])];
    let stages = [];
    try {
      if (req.body.stages) stages = JSON.parse(req.body.stages);
    } catch {}

    const defaultStage = normStage(req.body.stage);
    const capturedAt = req.body.capturedAt ? new Date(req.body.capturedAt) : null;
    const lat = req.body.latitude ? Number(req.body.latitude) : null;
    const lng = req.body.longitude ? Number(req.body.longitude) : null;
    const created = [];

    if (files.length) {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const imageHash = f.mimetype.startsWith("image/")
          ? createHash("sha256").update(fs.readFileSync(f.path)).digest("hex")
          : null;
        const item = await prisma.projectEvidence.create({
          data: {
            projectId: p.id,
            submittedById: req.user.id,
            description: req.body.description,
            evidenceType: req.body.evidenceType || "GROUND_PHOTO",
            stage: normStage(stages[i] || defaultStage),
            fileUrl: `/uploads/${f.filename}`,
            imageHash,
            latitude: lat,
            longitude: lng,
            capturedAt,
            verificationStatus: "PENDING"
          }
        });
        created.push(item);
      }
    } else {
      const item = await prisma.projectEvidence.create({
        data: {
          projectId: p.id,
          submittedById: req.user.id,
          description: req.body.description,
          evidenceType: req.body.evidenceType || "GROUND_PHOTO",
          stage: defaultStage,
          fileUrl: null,
          imageHash: null,
          latitude: lat,
          longitude: lng,
          capturedAt,
          verificationStatus: "PENDING"
        }
      });
      created.push(item);
    }

    await analyze(p.id);
    await prisma.auditLog.create({
      data: {
        schoolId: p.schoolId,
        actorId: req.user.id,
        action: "PROJECT_EVIDENCE_SUBMITTED",
        entityType: "ProjectEvidence",
        entityId: created[0].id
      }
    });

    res.status(201).json({ items: created, count: created.length });
  } catch (e) {
    next(e);
  }
});

// Independent verification & approval of individual project evidence
router.post("/:id/evidence/:evidenceId/verify", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const ev = await prisma.projectEvidence.findFirst({
      where: { id: req.params.evidenceId, projectId: req.params.id }
    });
    if (!ev) return res.status(404).json({ error: "Project evidence not found" });
    if (ev.submittedById === req.user.id) {
      return res
        .status(403)
        .json({ error: "Independent verification required: you cannot verify evidence you submitted yourself" });
    }

    const decision = String(req.body?.decision || "").toUpperCase();
    if (!["APPROVED", "REJECTED", "NEEDS_MORE_EVIDENCE"].includes(decision)) {
      return res.status(400).json({ error: "Invalid verification decision" });
    }

    const note = String(req.body?.note || "").trim().slice(0, 500) || null;
    const updated = await prisma.projectEvidence.update({
      where: { id: ev.id },
      data: {
        verificationStatus: decision,
        verifiedById: req.user.id,
        verifiedAt: new Date(),
        verificationNote: note
      },
      include: {
        submittedBy: { select: { id: true, name: true, role: true } },
        verifiedBy: { select: { id: true, name: true, role: true } }
      }
    });

    const p = await prisma.governmentProject.findUnique({ where: { id: req.params.id } });
    if (p && decision === "APPROVED" && p.verificationStatus === "PENDING_VERIFICATION") {
      await prisma.governmentProject.update({
        where: { id: p.id },
        data: { verificationStatus: "PARTIALLY_VERIFIED" }
      });
    }

    await analyze(req.params.id);
    await prisma.auditLog.create({
      data: {
        schoolId: p?.schoolId,
        actorId: req.user.id,
        action: `PROJECT_EVIDENCE_${decision}`,
        entityType: "ProjectEvidence",
        entityId: ev.id
      }
    });

    res.json(updated);
  } catch (e) {
    next(e);
  }
});

// Project-level independent verification & approval
router.post("/:id/verify", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const p = await prisma.governmentProject.findUnique({
      where: { id: req.params.id },
      include: { evidence: true }
    });
    if (!p) return res.status(404).json({ error: "Project not found" });

    const decision = String(req.body?.decision || "").toUpperCase();
    if (!["APPROVED", "DISPUTED", "NEEDS_MORE_EVIDENCE"].includes(decision)) {
      return res.status(400).json({ error: "Invalid project verification decision" });
    }

    const approvedEvidence = p.evidence.filter((e) => e.verificationStatus === "APPROVED");
    if (decision === "APPROVED" && approvedEvidence.length === 0) {
      return res
        .status(400)
        .json({ error: "Approve at least one ground evidence item before approving the project" });
    }

    const note = String(req.body?.note || "").trim().slice(0, 500) || null;
    const updated = await prisma.governmentProject.update({
      where: { id: p.id },
      data: {
        verificationStatus: decision,
        verifiedById: req.user.id,
        verifiedAt: new Date(),
        verificationNote: note
      },
      include: { ...include, aiAnalysis: true }
    });

    await analyze(p.id);
    await prisma.auditLog.create({
      data: {
        schoolId: p.schoolId,
        actorId: req.user.id,
        action: `PROJECT_VERIFICATION_${decision}`,
        entityType: "GovernmentProject",
        entityId: p.id
      }
    });

    res.json(anonProject(updated, req.user.id));
  } catch (e) {
    next(e);
  }
});

router.post("/:id/milestones", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const { title, expectedProgress, dueDate, notes } = req.body;
    if (
      !title ||
      !Number.isFinite(Number(expectedProgress)) ||
      Number(expectedProgress) < 0 ||
      Number(expectedProgress) > 100
    ) {
      return res.status(400).json({ error: "Valid milestone title and 0-100 expected progress required" });
    }

    const m = await prisma.projectMilestone.create({
      data: {
        projectId: req.params.id,
        title,
        expectedProgress: Number(expectedProgress),
        dueDate: dueDate ? new Date(dueDate) : null,
        notes: notes || null
      }
    });

    await analyze(req.params.id);
    res.status(201).json(m);
  } catch (e) {
    next(e);
  }
});

router.post("/:id/investigations", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const { decision, findings, actionTaken } = req.body;
    if (!decision || !findings || findings.trim().length < 10) {
      return res
        .status(400)
        .json({ error: "Decision and findings (at least 10 characters) are required" });
    }

    const inv = await prisma.projectInvestigation.create({
      data: {
        projectId: req.params.id,
        adminId: req.user.id,
        decision,
        findings,
        actionTaken: actionTaken || null
      }
    });

    await analyze(req.params.id);
    const p = await prisma.governmentProject.findUnique({ where: { id: req.params.id } });
    await prisma.auditLog.create({
      data: {
        schoolId: p?.schoolId,
        actorId: req.user.id,
        action: "PROJECT_INVESTIGATED",
        entityType: "GovernmentProject",
        entityId: req.params.id
      }
    });

    res.status(201).json(inv);
  } catch (e) {
    next(e);
  }
});

router.post("/ocr/extract", auth, allow("ADMIN"), upload.single("document"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Upload an image or PDF document" });
  if (req.file.mimetype === "application/pdf") {
    fs.unlink(req.file.path, () => {});
    return res.json({
      text: "PDF uploaded. This MVP OCR endpoint currently extracts text from JPG/PNG/WebP images; enter PDF details manually or convert the page to an image.",
      fields: {},
      school: null,
      needsManualReview: true
    });
  }

  let worker, timer;
  try {
    const run = (async () => {
      worker = await createWorker("eng", 1, { errorHandler: () => {} });
      return worker.recognize(req.file.path);
    })();
    const limit = new Promise((_, rej) => {
      timer = setTimeout(() => rej(new Error("OCR timed out")), 90000);
    });
    const result = await Promise.race([run, limit]);
    const parsed = await parseDocument(result.data.text, prisma);
    res.json({
      text: result.data.text,
      confidence: result.data.confidence,
      fields: parsed.fields,
      school: parsed.school,
      needsManualReview: true
    });
  } catch (e) {
    const offline = /fetch failed|network|ENOTFOUND|ECONN|timed out/i.test(String(e?.message || e));
    res.status(503).json({
      error: offline
        ? "OCR could not load its language data. The first scan needs an internet connection; try again when online, or enter the details manually."
        : "OCR could not process this document. Enter the details manually.",
      detail: String(e?.message || e)
    });
  } finally {
    clearTimeout(timer);
    if (worker) await worker.terminate().catch(() => {});
    fs.unlink(req.file.path, () => {});
  }
});

// Re-read values from OCR text the admin has corrected by hand. Suggestions only; nothing is saved.
router.post("/ocr/parse", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const text = String(req.body?.text || "");
    if (text.trim().length < 5) {
      return res.status(400).json({ error: "Paste or extract some document text first" });
    }
    if (text.length > 20000) return res.status(400).json({ error: "Text is too long" });
    const parsed = await parseDocument(text, prisma);
    res.json({ text, fields: parsed.fields, school: parsed.school, needsManualReview: true });
  } catch (e) {
    next(e);
  }
});

router.get("/admin/alerts/list", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const rows = await prisma.governmentProject.findMany({
      include: { ...include, aiAnalysis: true },
      orderBy: { updatedAt: "desc" }
    });
    res.json(anonProjects(rows.filter((p) => p.aiAnalysis && p.aiAnalysis.riskScore >= 0.3), req.user.id));
  } catch (e) {
    next(e);
  }
});

export default router;