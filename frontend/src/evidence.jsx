import React, { useEffect, useState } from "react";
import {
  Columns,
  SlidersHorizontal,
  X,
  CheckCircle,
  Clock,
  AlertTriangle,
  Image as ImageIcon,
} from "lucide-react";
import { asset } from "./api";

export const STAGES = [
  ["BEFORE", "Before work"],
  ["DURING", "During work"],
  ["AFTER", "After completion"],
];

export const STAGE_LABEL = {
  BEFORE: "Before",
  DURING: "During",
  AFTER: "After",
  GENERAL: "General",
};

export function StageBadge({ stage }) {
  const s = String(stage || "GENERAL").toUpperCase();
  return (
    <span className={`stage-badge ${s.toLowerCase()}`}>
      {STAGE_LABEL[s] || s}
    </span>
  );
}

export function VerificationBadge({ status }) {
  const s = String(status || "PENDING").toUpperCase();
  const map = {
    APPROVED: ["Approved", "verified"],
    VERIFIED: ["Verified", "verified"],
    REJECTED: ["Rejected", "rejected"],
    DISPUTED: ["Disputed", "rejected"],
    NEEDS_MORE_EVIDENCE: ["Needs evidence", "needs_more_evidence"],
    PARTIALLY_VERIFIED: ["Partially verified", "needs_more_evidence"],
    PENDING: ["Pending verification", "submitted"],
    PENDING_VERIFICATION: ["Pending verification", "submitted"],
  };
  const [label, cls] = map[s] || [s.replaceAll("_", " "), "submitted"];
  return <span className={`status ${cls}`}>{label}</span>;
}

export function EvidenceGallery({
  items = [],
  showStage = true,
  showStatus = false,
}) {
  const [preview, setPreview] = useState(null);
  if (!items.length) return null;
  return (
    <>
      <div className="evidence-gallery">
        {items.map((item, idx) => {
          const url = item.imageUrl || item.fileUrl;
          if (!url) return null;
          const isPdf = url.toLowerCase().endsWith(".pdf");
          return (
            <div className="evidence-item" key={item.id || idx}>
              {isPdf ? (
                <a
                  className="evidence-pdf"
                  href={asset(url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  PDF Document #{idx + 1}
                </a>
              ) : (
                <button
                  type="button"
                  className="evidence-img-btn"
                  onClick={() => setPreview({ url: asset(url), item })}
                >
                  <img
                    className="evidence-thumb"
                    src={asset(url)}
                    alt={item.description || `Evidence ${idx + 1}`}
                  />
                </button>
              )}
              <div className="evidence-item-meta">
                {showStage && item.stage && <StageBadge stage={item.stage} />}
                {showStatus && item.verificationStatus && (
                  <VerificationBadge status={item.verificationStatus} />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {preview && (
        <div className="lightbox" onClick={() => setPreview(null)}>
          <div className="lightbox-box" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              onClick={() => setPreview(null)}
              aria-label="Close preview"
            >
              <X size={18} />
            </button>
            <img src={preview.url} alt="Evidence preview" />
            <div className="lightbox-cap">
              {preview.item?.stage && <StageBadge stage={preview.item.stage} />}
              {preview.item?.description && (
                <span>{preview.item.description}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function MultiFilePicker({
  files = [],
  onChange,
  accept = "image/jpeg,image/png,image/webp",
  max = 6,
  stages = [],
  onStageChange,
  showStages = false,
}) {
  const [previews, setPreviews] = useState([]);
  useEffect(() => {
    const urls = files.map((f) =>
      f.type.startsWith("image/") ? URL.createObjectURL(f) : null,
    );
    setPreviews(urls);
    return () => urls.forEach((u) => u && URL.revokeObjectURL(u));
  }, [files]);

  function addFiles(e) {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;
    const next = [...files, ...picked].slice(0, max);
    onChange(next);
    e.target.value = "";
  }

  function removeAt(idx) {
    onChange(files.filter((_, i) => i !== idx));
  }

  return (
    <div className="multi-picker">
      <input type="file" multiple accept={accept} onChange={addFiles} />
      {files.length > 0 && (
        <div className="picked-grid">
          {files.map((f, i) => (
            <div className="picked-item" key={`${f.name}-${i}`}>
              {previews[i] ? (
                <img src={previews[i]} alt={f.name} />
              ) : (
                <div className="picked-file">
                  <ImageIcon size={16} />
                  <span>{f.name}</span>
                </div>
              )}
              <div className="picked-meta">
                <small title={f.name}>{f.name}</small>
                <small>{(f.size / 1024 / 1024).toFixed(2)} MB</small>
                {showStages && onStageChange && (
                  <select
                    value={stages[i] || "BEFORE"}
                    onChange={(e) => onStageChange(i, e.target.value)}
                  >
                    <option value="BEFORE">Before</option>
                    <option value="DURING">During</option>
                    <option value="AFTER">After</option>
                  </select>
                )}
              </div>
              <button
                type="button"
                className="picked-remove"
                onClick={() => removeAt(i)}
                title="Remove file"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BeforeAfterComparison({
  project,
  approvedOnly = false,
  compact = false,
}) {
  const [mode, setMode] = useState("split");
  const [pos, setPos] = useState(50);
  const all = (project?.evidence || []).filter(
    (e) =>
      e.fileUrl &&
      !/\.pdf$/i.test(e.fileUrl) &&
      (!approvedOnly || e.verificationStatus === "APPROVED"),
  );
  const byStage = (st) =>
    all.filter((e) => (e.stage || "DURING").toUpperCase() === st);
  const pick = (arr) => {
    const app = arr.filter((e) => e.verificationStatus === "APPROVED");
    return (app.length ? app : arr)[0] || null;
  };
  const beforeList = byStage("BEFORE");
  const duringList = byStage("DURING");
  const afterList = byStage("AFTER");
  const before = pick(beforeList);
  const after = afterList.length
    ? afterList
        .filter((e) => e.verificationStatus === "APPROVED")
        .slice(-1)[0] || afterList[afterList.length - 1]
    : null;

  if (!before && !after && !duringList.length) return null;

  return (
    <div className={`ba-box${compact ? " compact" : ""}`}>
      <div className="ba-head">
        <div>
          <b>Before &amp; After comparison</b>
          <small>
            {beforeList.length} Before · {duringList.length} During ·{" "}
            {afterList.length} After
          </small>
        </div>
        {before && after && (
          <div className="ba-toggle">
            <button
              type="button"
              className={mode === "split" ? "active" : ""}
              onClick={() => setMode("split")}
            >
              <SlidersHorizontal size={13} /> Slider
            </button>
            <button
              type="button"
              className={mode === "side" ? "active" : ""}
              onClick={() => setMode("side")}
            >
              <Columns size={13} /> Side-by-side
            </button>
          </div>
        )}
      </div>

      {before && after && mode === "split" ? (
        <div className="ba-slider-wrap">
          <div className="ba-slider">
            <img
              className="ba-img-base"
              src={asset(after.fileUrl)}
              alt="After completion"
            />
            <div
              className="ba-overlay"
              style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
            >
              <img src={asset(before.fileUrl)} alt="Before work" />
            </div>
            <div className="ba-divider" style={{ left: `${pos}%` }}>
              <span />
            </div>
            <span className="ba-tag left">BEFORE</span>
            <span className="ba-tag right">AFTER</span>
          </div>
          <input
            className="ba-range"
            type="range"
            min="0"
            max="100"
            value={pos}
            onChange={(e) => setPos(Number(e.target.value))}
            aria-label="Before and after comparison slider"
          />
        </div>
      ) : (
        <div className="ba-grid">
          <div className="ba-slot">
            <div className="ba-slot-head">
              <StageBadge stage="BEFORE" />
              {before && (
                <VerificationBadge status={before.verificationStatus} />
              )}
            </div>
            {before ? (
              <>
                <img src={asset(before.fileUrl)} alt="Before work" />
                <small>{before.description}</small>
              </>
            ) : (
              <div className="ba-empty">No Before photo</div>
            )}
          </div>
          {!compact && (
            <div className="ba-slot">
              <div className="ba-slot-head">
                <StageBadge stage="DURING" />
                {duringList[0] && (
                  <VerificationBadge
                    status={duringList[0].verificationStatus}
                  />
                )}
              </div>
              {duringList[0] ? (
                <>
                  <img src={asset(duringList[0].fileUrl)} alt="During work" />
                  <small>{duringList[0].description}</small>
                </>
              ) : (
                <div className="ba-empty">No During photo</div>
              )}
            </div>
          )}
          <div className="ba-slot">
            <div className="ba-slot-head">
              <StageBadge stage="AFTER" />
              {after && <VerificationBadge status={after.verificationStatus} />}
            </div>
            {after ? (
              <>
                <img src={asset(after.fileUrl)} alt="After completion" />
                <small>{after.description}</small>
              </>
            ) : (
              <div className="ba-empty">No After photo yet</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
