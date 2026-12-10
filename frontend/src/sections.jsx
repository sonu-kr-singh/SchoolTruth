import React, { useEffect, useState } from "react";
import {
  School,
  ClipboardCheck,
  Clock,
  CheckCircle,
  FilePlus,
  Wallet,
  MapPin,
  UserCheck,
  Users,
} from "lucide-react";
import { api } from "./api";
import { Header, ReportTable, SectionLink, isOpen } from "./ui";

function Stats({ items }) {
  return (
    <div className="statgrid">
      {items.map(([n, v, I]) => (
        <div className="stat" key={n}>
          <div className="stat-icon">
            <I />
          </div>
          <small>{n}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}

function MySchool({ user }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    if (user.schoolId)
      api(`/schools/${user.schoolId}`)
        .then(setS)
        .catch(() => {});
  }, [user.schoolId]);
  if (!user.schoolId)
    return (
      <div className="notice">
        <span>
          <b>No school linked</b>
          <small>
            Your account is not linked to a school, so you cannot submit
            observations. Contact the administrator.
          </small>
        </span>
      </div>
    );
  if (!s) return null;
  return (
    <div className="schoolcard my-school">
      <div className="school-icon">
        <School />
      </div>
      <b>{s.name}</b>
      <small>
        <MapPin size={13} />
        {[s.village, s.block, s.district].filter(Boolean).join(", ")}
      </small>
      <small>
        UDISE {s.udiseCode} ·{" "}
        {s.managementType === "GOVERNMENT"
          ? "Government school"
          : "Management type unverified"}
      </small>
      <SectionLink to={`/schools/${s.id}`}>View school profile →</SectionLink>
    </div>
  );
}

// ---------------- Student section ----------------
export function StudentHome({ user }) {
  const [reports, setReports] = useState([]),
    [err, setErr] = useState("");
  useEffect(() => {
    api("/reports")
      .then(setReports)
      .catch((e) => setErr(e.message));
  }, []);
  return (
    <>
      <Header
        eyebrow="STUDENT SECTION"
        title={`Hello, ${user.name.split(" ")[0]}`}
        sub="Report what you observe at your school. The administrator reviews every submission."
      />
      {err && <div className="error">{err}</div>}
      <Stats
        items={[
          ["My observations", reports.length, ClipboardCheck],
          ["Awaiting review", reports.filter(isOpen).length, Clock],
          [
            "Verified",
            reports.filter((r) => r.status === "VERIFIED").length,
            CheckCircle,
          ],
          [
            "Resolved",
            reports.filter((r) => r.status === "RESOLVED").length,
            CheckCircle,
          ],
        ]}
      />
      <div className="sectionhead">
        <div>
          <h2>Your school</h2>
          <p>You can submit observations for this school only</p>
        </div>
        <SectionLink to="/submit">
          <span className="btn primary">
            <FilePlus size={15} /> Submit observation
          </span>
        </SectionLink>
      </div>
      <MySchool user={user} />
      <div className="sectionhead">
        <div>
          <h2>Your recent observations</h2>
          <p>Status of what you have submitted</p>
        </div>
        <SectionLink to="/reports">View all →</SectionLink>
      </div>
      <ReportTable reports={reports.slice(0, 6)} />
      <div className="notice district-note">
        <span>
          <b>You are anonymous</b>
          <small>
            Teachers and administrators cannot see your name on your
            observations or evidence. They see "Anonymous student".
          </small>
        </span>
      </div>
      <div className="notice district-note">
        <span>
          <b>Stay safe</b>
          <small>
            Do not photograph children's faces or personal documents, and do not
            name or accuse individuals. Describe only what you can see.
          </small>
        </span>
      </div>
    </>
  );
}

// ---------------- Teacher section ----------------
export function TeacherHome({ user }) {
  const [reports, setReports] = useState([]),
    [projects, setProjects] = useState([]),
    [err, setErr] = useState("");
  useEffect(() => {
    api("/reports")
      .then(setReports)
      .catch((e) => setErr(e.message));
    api("/projects")
      .then(setProjects)
      .catch(() => {});
  }, []);
  return (
    <>
      <Header
        eyebrow="TEACHER SECTION"
        title={`Welcome, ${user.name.split(" ")[0]}`}
        sub="Follow observations and fund projects at your school, and add evidence."
      />
      {err && <div className="error">{err}</div>}
      <Stats
        items={[
          ["School observations", reports.length, ClipboardCheck],
          ["Awaiting admin review", reports.filter(isOpen).length, Clock],
          [
            "Verified",
            reports.filter((r) => ["VERIFIED", "RESOLVED"].includes(r.status))
              .length,
            CheckCircle,
          ],
          ["School projects", projects.length, Wallet],
        ]}
      />
      <div className="sectionhead">
        <div>
          <h2>Your school</h2>
          <p>Observations and projects are limited to this school</p>
        </div>
        <SectionLink to="/submit">
          <span className="btn primary">
            <FilePlus size={15} /> Submit observation
          </span>
        </SectionLink>
      </div>
      <MySchool user={user} />
      <div className="sectionhead">
        <div>
          <h2>Recent observations at your school</h2>
          <p>
            Submitted by students and teachers; final verification is by the
            administrator
          </p>
        </div>
        <SectionLink to="/reports">View all →</SectionLink>
      </div>
      <ReportTable reports={reports.slice(0, 6)} />
      <div className="sectionhead">
        <div>
          <h2>Fund projects at your school</h2>
          <p>Add ground evidence to official project records</p>
        </div>
        <SectionLink to="/projects">Open projects →</SectionLink>
      </div>
    </>
  );
}

// ---------------- Admin section ----------------
const FILTERS = [
  ["PENDING", "Pending"],
  ["APPROVED", "Approved"],
  ["REJECTED", "Rejected"],
  ["ALL", "All"],
];

export function TeacherApprovals({ compact }) {
  const [status, setStatus] = useState("PENDING"),
    [rows, setRows] = useState([]),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(""),
    [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    api(`/admin/teachers?status=${status}`)
      .then((r) => {
        setRows(r);
        setErr("");
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [status]);
  async function act(t, what) {
    let body;
    if (what === "reject") {
      const reason = window.prompt(
        `Reason for ${t.status === "APPROVED" ? "revoking" : "rejecting"} ${t.name} (shown to the teacher, optional):`,
        "",
      );
      if (reason === null) return;
      body = JSON.stringify({ reason });
    }
    setBusy(t.id);
    try {
      await api(`/admin/teachers/${t.id}/${what}`, { method: "POST", body });
      load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }
  const shown = compact ? rows.slice(0, 5) : rows;
  return (
    <>
      {!compact && (
        <div className="filter-tabs">
          {FILTERS.map(([k, l]) => (
            <button
              key={k}
              className={status === k ? "active" : ""}
              onClick={() => setStatus(k)}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {err && <div className="error">{err}</div>}
      {loading && <div className="empty">Loading…</div>}
      {!loading && shown.length === 0 && (
        <div className="empty">
          {status === "PENDING"
            ? "No teachers are waiting for verification."
            : "No teachers in this list."}
        </div>
      )}
      <div className="report-list">
        {shown.map((t) => (
          <article className="report-card teacher-card" key={t.id}>
            <div className="report-top">
              <span className="pill">TEACHER</span>
              <span
                className={`status ${t.status === "APPROVED" ? "verified" : t.status === "REJECTED" ? "rejected" : "submitted"}`}
              >
                {t.status}
              </span>
            </div>
            <h3>{t.name}</h3>
            <div className="kv">
              <div>
                <small>Email</small>
                <b>{t.email}</b>
              </div>
              <div>
                <small>Employee / service ID</small>
                <b>{t.employeeId || "—"}</b>
              </div>
              <div>
                <small>School</small>
                <b>{t.school?.name || "—"}</b>
                <small>
                  {t.school
                    ? `${t.school.district} · UDISE ${t.school.udiseCode}`
                    : ""}
                </small>
              </div>
              <div>
                <small>Applied</small>
                <b>{new Date(t.createdAt).toLocaleString()}</b>
              </div>
            </div>
            {t.reviewNote && t.status === "REJECTED" && (
              <small className="hint">Reason given: {t.reviewNote}</small>
            )}
            <div className="actions">
              {t.status !== "APPROVED" && (
                <button
                  disabled={busy === t.id}
                  onClick={() => act(t, "approve")}
                >
                  Verify &amp; approve
                </button>
              )}
              {t.status !== "REJECTED" && (
                <button
                  className="danger"
                  disabled={busy === t.id}
                  onClick={() => act(t, "reject")}
                >
                  {t.status === "APPROVED" ? "Revoke access" : "Reject"}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export function TeacherApprovalsPage() {
  return (
    <>
      <Header
        eyebrow="ADMIN SECTION"
        title="Teacher verification"
        sub="Teachers cannot sign in until you verify their identity and school. Check the employee ID before approving."
      />
      <TeacherApprovals />
    </>
  );
}

export function PendingTeachersPanel() {
  const [n, setN] = useState(null);
  useEffect(() => {
    api("/admin/pending-count")
      .then((r) => setN(r.teachers))
      .catch(() => {});
  }, []);
  if (!n) return null;
  return (
    <>
      <div className="sectionhead">
        <div>
          <h2>
            Teachers awaiting verification{" "}
            <span className="count-badge">{n}</span>
          </h2>
          <p>These accounts cannot sign in until you approve them</p>
        </div>
        <SectionLink to="/teachers">Open queue →</SectionLink>
      </div>
      <TeacherApprovals compact />
    </>
  );
}

export function StudentsPage() {
  const [rows, setRows] = useState([]),
    [q, setQ] = useState(""),
    [err, setErr] = useState("");
  useEffect(() => {
    api("/admin/students")
      .then(setRows)
      .catch((e) => setErr(e.message));
  }, []);
  const t = q.trim().toLowerCase(),
    shown = rows.filter((s) =>
      `${s.name} ${s.email} ${s.school?.name || ""} ${s.school?.district || ""}`
        .toLowerCase()
        .includes(t),
    );
  return (
    <>
      <Header
        eyebrow="ADMIN SECTION"
        title="Students"
        sub="Self-registered student accounts and their schools."
      />
      <input
        className="search"
        placeholder="Search name, email or school…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {err && <div className="error">{err}</div>}
      {shown.length === 0 ? (
        <div className="empty">No student accounts yet.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>School</th>
                <th>District</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id}>
                  <td>
                    <b>{s.name}</b>
                  </td>
                  <td>{s.email}</td>
                  <td>{s.school?.name || "—"}</td>
                  <td>{s.school?.district || "—"}</td>
                  <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
