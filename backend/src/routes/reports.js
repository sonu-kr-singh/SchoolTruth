import { Router } from "express";
import multer from "multer";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import { fileURLToPath } from "url";
import { prisma } from "../server.js";
import { auth, allow } from "../middleware/auth.js";
import { anonReports } from "../anonymity.js";
import { withSla } from "../sla.js";

const router = Router();
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
fs.mkdirSync(dir, { recursive: true });

const storage = multer.diskStorage({
  destination: dir,
  filename: (req, file, cb) =>
    cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    cb(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype))
});

const adverse = ["NOT_FUNCTIONAL", "DAMAGED", "NOT_AVAILABLE", "PARTIALLY_FUNCTIONAL"];
const positive = ["FUNCTIONAL", "AVAILABLE", "GOOD"];
const REPORT_STAGES = ["BEFORE", "DURING", "AFTER", "GENERAL"];
const normStage = (s) =>
  REPORT_STAGES.includes(String(s || "").toUpperCase()) ? String(s).toUpperCase() : "GENERAL";

function riskLevel(score) {
  return score >= 0.75 ? "HIGH" : score >= 0.45 ? "MEDIUM" : "LOW";
}

function actionFor(signals) {
  if (signals.some((x) => x.code === "DUPLICATE_IMAGE")) {
    return "Compare the reused photograph with the earlier report and request a fresh, location-relevant photograph.";
  }
  if (signals.some((x) => x.code === "REPEATED_DISCREPANCY")) {
    return "Arrange an independent physical inspection of this facility and compare it with the official infrastructure register.";
  }
  if (signals.some((x) => x.code === "OFFICIAL_RECORD_MISMATCH")) {
    return "Check the official facility record, inspect the submitted photograph and seek an independent confirmation.";
  }
  if (signals.some((x) => x.code === "REPORT_BURST")) {
    return "Review the recent submissions together and check whether they describe separate observations or duplicate entries.";
  }
  return "Review the observation and evidence. If evidence is insufficient, request additional information before deciding.";
}

async function computeImageHash(filePath, filename) {
  const fallbackHash = crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex");

  const base = process.env.AI_SERVICE_URL || "http://localhost:8000";
  try {
    const form = new FormData();
    form.append("file", new Blob([fs.readFileSync(filePath)]), filename);
    const response = await fetch(`${base}/analyze`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(12000)
    });
    if (response.ok) {
      const vision = await response.json();
      if (vision.imageHash) return vision.imageHash;
    }
  } catch (err) {
    console.warn("AI image service unavailable, using SHA-256 fallback:", err.message);
  }
  return fallbackHash;
}

export async function scoreReport(reportId) {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    include: { infrastructure: true, evidence: true }
  });
  if (!report) return null;

  const signals = [];
  let score = 0;

  const reported = String(report.infrastructure?.reportedCondition || "").toUpperCase();
  const observed = String(report.observedCondition || "").toUpperCase();
  if (adverse.includes(observed) && positive.includes(reported)) {
    score += 0.55;
    signals.push({
      code: "OFFICIAL_RECORD_MISMATCH",
      label: "Observation conflicts with official record",
      detail: `Official record says ${reported}; submitted observation says ${observed}.`
    });
  }

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  if (report.infrastructureId) {
    const previous = await prisma.report.count({
      where: {
        id: { not: report.id },
        infrastructureId: report.infrastructureId,
        createdAt: { gte: since },
        observedCondition: { in: adverse }
      }
    });
    if (previous >= 2) {
      const add = previous >= 4 ? 0.6 : 0.45;
      score += add;
      signals.push({
        code: "REPEATED_DISCREPANCY",
        label: "Repeated complaints for the same facility",
        detail: `${previous + 1} adverse observations for this facility in the last 30 days.`
      });
    }
  }

  const hashes = (report.evidence || []).map((e) => e.imageHash).filter(Boolean);
  if (hashes.length) {
    const duplicate = await prisma.evidence.findFirst({
      where: {
        imageHash: { in: hashes },
        reportId: { not: report.id }
      },
      include: { report: { select: { id: true, schoolId: true, createdAt: true } } }
    });
    if (duplicate) {
      score += 0.45;
      signals.push({
        code: "DUPLICATE_IMAGE",
        label: "Photograph appears in an earlier report",
        detail: `The same image hash is associated with report ${duplicate.reportId.slice(0, 8)}.`
      });
    }
  }

  const burst = await prisma.report.count({
    where: {
      userId: report.userId,
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    }
  });
  if (burst >= 5) {
    score += 0.4;
    signals.push({
      code: "REPORT_BURST",
      label: "Unusually frequent submissions",
      detail: `This account has submitted ${burst} reports in the last 24 hours. Review for duplicates; this is not evidence of abuse.`
    });
  }

  if (!report.evidence?.length) {
    signals.push({
      code: "NO_PHOTO_EVIDENCE",
      label: "No photograph attached",
      detail: "The report has no image evidence. Consider requesting supporting evidence during review."
    });
  }

  score = Math.min(0.99, Number(score.toFixed(2)));
  if (!signals.length) {
    signals.push({
      code: "NO_RULE_TRIGGERED",
      label: "No configured anomaly rule triggered",
      detail: "This does not mean the facility is verified; the report still needs admin review."
    });
  }

  const aiResult = {
    predictedCategory: report.infrastructure?.facilityType || "USER_SELECTED_CATEGORY",
    confidence: 0,
    damageClass: "NOT_ASSESSED",
    anomalyScore: score,
    riskLevel: riskLevel(score),
    signals: JSON.stringify(signals),
    recommendedAction: actionFor(signals),
    explanation:
      "Transparent, rule-based risk triage using report-vs-record discrepancy, repeated reports, image reuse and submission frequency. It does not identify corruption or determine facility condition from pixels.",
    modelVersion: "multi-signal-triage-1.0"
  };

  return prisma.aiAnalysis.upsert({
    where: { reportId: report.id },
    create: { reportId: report.id, ...aiResult },
    update: aiResult
  });
}

router.get("/", auth, async (req, res, next) => {
  try {
    const where =
      req.user.role === "ADMIN"
        ? {}
        : req.user.role === "TEACHER"
          ? { schoolId: req.user.schoolId }
          : { userId: req.user.id };
    const rows = await prisma.report.findMany({
      where,
      include: {
        school: true,
        user: { select: { name: true, role: true } },
        infrastructure: true,
        evidence: true,
        aiAnalysis: true,
        verifications: {
          include: { reviewer: { select: { name: true, role: true } } },
          orderBy: { verifiedAt: "desc" }
        }
      },
      orderBy: { createdAt: "desc" }
    });
    res.json(withSla(anonReports(rows, req.user.id))); // student reporters stay anonymous to teachers and admins
  } catch (e) {
    next(e);
  }
});

router.get("/my", auth, async (req, res, next) => {
  try {
    const rows = await prisma.report.findMany({
      where: { userId: req.user.id },
      include: { school: true, evidence: true, aiAnalysis: true, verifications: true },
      orderBy: { createdAt: "desc" }
    });
    res.json(withSla(rows).map(({ verifications, ...r }) => r));
  } catch (e) {
    next(e);
  }
});

// Only students and teachers may submit complaints/observations. Admins are reviewers, not reporters.
const reportUpload = upload.fields([
  { name: "images", maxCount: 6 },
  { name: "image", maxCount: 1 }
]);

router.post("/", auth, allow("STUDENT", "TEACHER"), reportUpload, async (req, res, next) => {
  try {
    const { schoolId, infrastructureId, description, observedCondition, latitude, longitude, stage } =
      req.body;
    if (req.user.schoolId !== schoolId) {
      return res.status(403).json({ error: "You can only report for your associated school" });
    }
    if (!schoolId || !description || !observedCondition) {
      return res.status(400).json({ error: "School, description and observed condition required" });
    }

    const school = await prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) return res.status(404).json({ error: "School not found" });

    const infrastructure = infrastructureId
      ? await prisma.infrastructure.findUnique({ where: { id: infrastructureId } })
      : null;
    if (infrastructure && infrastructure.schoolId !== schoolId) {
      return res.status(400).json({ error: "Selected facility does not belong to this school" });
    }

    const files = [...(req.files?.images || []), ...(req.files?.image || [])];
    let stages = [];
    try {
      if (req.body.stages) stages = JSON.parse(req.body.stages);
    } catch {}

    const report = await prisma.report.create({
      data: {
        schoolId,
        userId: req.user.id,
        infrastructureId: infrastructureId || null,
        description,
        observedCondition,
        status: "SUBMITTED",
        evidence: files.length
          ? {
              create: files.map((f, i) => ({
                imageUrl: `/uploads/${f.filename}`,
                stage: normStage(stages[i] || stage),
                latitude: latitude ? Number(latitude) : null,
                longitude: longitude ? Number(longitude) : null
              }))
            }
          : undefined
      },
      include: { evidence: true }
    });

    await prisma.auditLog.create({
      data: {
        schoolId,
        actorId: req.user.id,
        action: "REPORT_SUBMITTED",
        entityType: "REPORT",
        entityId: report.id
      }
    });

    if (files.length) {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const ev = report.evidence[i];
        const imageHash = await computeImageHash(f.path, f.filename);
        if (ev && imageHash) {
          await prisma.evidence.update({ where: { id: ev.id }, data: { imageHash } });
        }
      }
    }

    await scoreReport(report.id);
    await prisma.report.update({ where: { id: report.id }, data: { status: "PENDING_ADMIN_REVIEW" } });

    const result = await prisma.report.findUnique({
      where: { id: report.id },
      include: {
        school: true,
        user: { select: { name: true, role: true } },
        infrastructure: true,
        evidence: true,
        aiAnalysis: true
      }
    });
    res.status(201).json(result);
  } catch (e) {
    next(e);
  }
});

// Add follow-up images to an existing complaint (e.g. when NEEDS_MORE_EVIDENCE).
router.post("/:id/evidence", auth, allow("STUDENT", "TEACHER"), reportUpload, async (req, res, next) => {
  try {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) return res.status(404).json({ error: "Report not found" });
    if (report.userId !== req.user.id && req.user.schoolId !== report.schoolId) {
      return res.status(403).json({ error: "Not allowed" });
    }

    const files = [...(req.files?.images || []), ...(req.files?.image || [])];
    if (!files.length) return res.status(400).json({ error: "Upload at least one image" });

    const st = normStage(req.body.stage);
    const created = await Promise.all(
      files.map(async (f) => {
        const imageHash = await computeImageHash(f.path, f.filename);
        return prisma.evidence.create({
          data: {
            reportId: report.id,
            imageUrl: `/uploads/${f.filename}`,
            stage: st,
            imageHash
          }
        });
      })
    );

    await scoreReport(report.id);

    if (report.status === "NEEDS_MORE_EVIDENCE") {
      await prisma.report.update({ where: { id: report.id }, data: { status: "PENDING_ADMIN_REVIEW" } });
    }

    await prisma.auditLog.create({
      data: {
        schoolId: report.schoolId,
        actorId: req.user.id,
        action: "REPORT_EVIDENCE_ADDED",
        entityType: "REPORT",
        entityId: report.id
      }
    });

    res.status(201).json(created);
  } catch (e) {
    next(e);
  }
});

// Verification authority belongs only to admins.
router.post("/:id/review", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) return res.status(404).json({ error: "Report not found" });
    if (report.userId === req.user.id) {
      return res
        .status(403)
        .json({ error: "Independent verification required: you cannot verify your own complaint" });
    }

    const { decision, remarks } = req.body;
    if (!["VERIFIED", "REJECTED", "NEEDS_MORE_EVIDENCE"].includes(decision)) {
      return res.status(400).json({ error: "Invalid decision" });
    }

    const status =
      decision === "VERIFIED"
        ? "VERIFIED"
        : decision === "REJECTED"
          ? "REJECTED"
          : "NEEDS_MORE_EVIDENCE";

    const result = await prisma.$transaction(async (tx) => {
      const verification = await tx.verification.create({
        data: {
          reportId: report.id,
          reviewerId: req.user.id,
          decision,
          remarks: remarks || ""
        }
      });
      await tx.report.update({ where: { id: report.id }, data: { status } });
      await tx.auditLog.create({
        data: {
          schoolId: report.schoolId,
          actorId: req.user.id,
          action: `ADMIN_${decision}`,
          entityType: "REPORT",
          entityId: report.id
        }
      });
      return verification;
    });

    res.status(201).json(result);
  } catch (e) {
    next(e);
  }
});

router.post("/:id/resolve", auth, allow("ADMIN"), async (req, res, next) => {
  try {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) return res.status(404).json({ error: "Report not found" });
    if (report.status !== "VERIFIED") {
      return res.status(400).json({ error: "Only admin-verified reports can be resolved" });
    }

    const updated = await prisma.report.update({
      where: { id: report.id },
      data: { status: "RESOLVED" }
    });

    await prisma.auditLog.create({
      data: {
        schoolId: report.schoolId,
        actorId: req.user.id,
        action: "REPORT_RESOLVED",
        entityType: "REPORT",
        entityId: report.id
      }
    });

    res.json(updated);
  } catch (e) {
    next(e);
  }
});

export default router;