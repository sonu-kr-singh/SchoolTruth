import React, { useEffect, useState } from "react";
import {
  Routes,
  Route,
  Navigate,
  Link,
  NavLink,
  useParams,
} from "react-router-dom";
import {
  ShieldCheck,
  School,
  LayoutDashboard,
  FilePlus,
  ClipboardCheck,
  LogOut,
  MapPin,
  AlertTriangle,
  CheckCircle,
  Image as ImageIcon,
  Clock,
  Users,
  Activity,
  Wallet,
  FileText,
  Upload,
  BarChart3,
  Home,
  UserCheck,
  GraduationCap,
} from "lucide-react";
import { Landing, AuthPage } from "./auth";
import {
  Header,
  ReportTable,
  Status,
  SlaBadge,
  BaseCtx,
  useBase,
  ROLE_INFO,
} from "./ui";
import {
  BeforeAfterComparison,
  EvidenceGallery,
  MultiFilePicker,
  StageBadge,
  VerificationBadge,
  STAGES,
} from "./evidence";
import {
  StudentHome,
  TeacherHome,
  TeacherApprovalsPage,
  StudentsPage,
  PendingTeachersPanel,
} from "./sections";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { ComplaintQueue, Audit } from "./queues";
import { api, token, asset } from "./api";
const money = (n) => Number(n || 0).toLocaleString();
function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    if (token())
      api("/auth/me")
        .then(setUser)
        .catch(() => localStorage.removeItem("st_token"))
        .finally(() => setLoading(false));
    else setLoading(false);
  }, []);
  const logout = () => {
    localStorage.removeItem("st_token");
    setUser(null);
  };
  if (loading) return <div className="center">Loading SchoolTruth…</div>;
  const home = user ? `/${user.role.toLowerCase()}` : "/";
  const section = (role) =>
    user ? (
      user.role === role ? (
        <Shell user={user} logout={logout} base={`/${role.toLowerCase()}`} />
      ) : (
        <Navigate to={home} replace />
      )
    ) : (
      <Navigate to={`/login/${role.toLowerCase()}`} replace />
    );
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/login/student" replace />} />
      <Route
        path="/login/:role"
        element={
          user ? (
            <Navigate to={home} replace />
          ) : (
            <AuthPage mode="login" onLogin={setUser} />
          )
        }
      />
      <Route
        path="/signup/:role"
        element={
          user ? <Navigate to={home} replace /> : <AuthPage mode="signup" />
        }
      />
      <Route path="/public" element={<PublicPortal />} />
      <Route path="/student/*" element={section("STUDENT")} />
      <Route path="/teacher/*" element={section("TEACHER")} />
      <Route path="/admin/*" element={section("ADMIN")} />
      <Route
        path="/*"
        element={user ? <Navigate to={home} replace /> : <Landing />}
      />
    </Routes>
  );
}

function PublicPortal() {
  const [data, setData] = useState([]),
    [schools, setSchools] = useState([]),
    [comparisons, setComparisons] = useState([]),
    [district, setDistrict] = useState("All districts"),
    [q, setQ] = useState(""),
    [err, setErr] = useState("");
  useEffect(() => {
    api("/schools/public/districts")
      .then(setData)
      .catch((e) => setErr(e.message));
    api("/schools/public")
      .then(setSchools)
      .catch((e) => setErr(e.message));
    api("/projects/public/comparisons")
      .then(setComparisons)
      .catch(() => {});
  }, []);
  const names = ODISHA_DISTRICTS;
  const filtered = schools.filter(
    (s) =>
      (district === "All districts" || s.district === district) &&
      `${s.name} ${s.district} ${s.block} ${s.udiseCode}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const filteredComparisons = comparisons.filter(
    (p) => district === "All districts" || p.school?.district === district,
  );
  return (
    <main className="landing public-portal">
      <nav className="topnav">
        <Link to="/" className="brand">
          <ShieldCheck /> SchoolTruth
        </Link>
        <Link className="btn primary" to="/login">
          Investigation workspace
        </Link>
      </nav>
      <section className="public-heading">
        <span className="eyebrow">OPEN SCHOOL INFORMATION · ODISHA</span>
        <h1>
          Public transparency
          <br />
          <em>portal.</em>
        </h1>
        <p>
          Explore government school directory records and aggregate public
          project information. Reported discrepancies are review signals, not
          proven corruption.
        </p>
      </section>
      {err && <div className="error">{err}</div>}
      <div className="statgrid">
        <div className="stat">
          <small>Government school records published</small>
          <strong>{data.reduce((n, d) => n + d.schoolCount, 0)}</strong>
        </div>
        <div className="stat">
          <small>Project records</small>
          <strong>{data.reduce((n, d) => n + d.projectCount, 0)}</strong>
        </div>
        <div className="stat">
          <small>Projects flagged for review</small>
          <strong>{data.reduce((n, d) => n + d.flaggedProjectCount, 0)}</strong>
        </div>
        <div className="stat">
          <small>Verified public reports</small>
          <strong>{data.reduce((n, d) => n + d.verifiedReports, 0)}</strong>
        </div>
      </div>
      <div className="sectionhead">
        <div>
          <h2>District-wise project review signals</h2>
          <p>
            Aggregated rule-based discrepancy indicators across published
            records
          </p>
        </div>
      </div>
      <div className="chart-card">
        <ResponsiveContainer width="100%" height={650}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ left: 12, right: 25 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} />
            <YAxis
              type="category"
              dataKey="district"
              width={115}
              tick={{ fontSize: 11 }}
            />
            <Tooltip />
            <Bar
              dataKey="flaggedProjectCount"
              name="Flagged project records"
              fill="#c58a2b"
              radius={[0, 5, 5, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sectionhead">
        <div>
          <h2>Verified Before &amp; After project comparisons</h2>
          <p>
            Only independently approved ground evidence is published here;
            reporter identities remain private
          </p>
        </div>
      </div>
      {filteredComparisons.length > 0 ? (
        <div className="report-list ba-public-list">
          {filteredComparisons.map((p) => (
            <article className="report-card" key={p.id}>
              <div className="report-top">
                <span className="pill">{p.category.replaceAll("_", " ")}</span>
                <VerificationBadge status={p.verificationStatus} />
              </div>
              <h3>{p.title}</h3>
              <small>
                {p.school?.name} · {p.school?.block}, {p.school?.district}
              </small>
              <div className="project-metrics">
                <div>
                  <small>Sanctioned</small>
                  <b>₹{money(p.sanctionedAmount)}</b>
                </div>
                <div>
                  <small>Expenditure</small>
                  <b>₹{money(p.reportedExpenditure)}</b>
                </div>
                <div>
                  <small>Reported progress</small>
                  <b>{p.reportedProgress}%</b>
                </div>
                <div>
                  <small>Observed progress</small>
                  <b>{p.observedProgress}%</b>
                </div>
              </div>
              <BeforeAfterComparison project={p} approvedOnly />
            </article>
          ))}
        </div>
      ) : (
        <div className="empty">
          No independently verified Before &amp; After project comparisons are
          published yet for this selection.
        </div>
      )}
      <div className="sectionhead">
        <div>
          <h2>Government school directory</h2>
          <p>
            Verified school records imported from official UDISE+/Odisha
            government sources
          </p>
        </div>
      </div>
      <div className="notice">
        <AlertTriangle size={18} />
        <span>
          <b>Directory coverage</b>
          <small>
            UDISE+ 2024–25 reports 48,625 government schools in Odisha. The live
            count below includes only school records actually imported and
            verified in this installation; it is not represented as complete
            until it matches an approved current register.
          </small>
        </span>
      </div>
      <div className="district-controls">
        <label>
          District
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
          >
            <option>All districts</option>
            {names.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <input
          className="search"
          placeholder="Search school, UDISE code, block…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="schoolgrid">
        {filtered.slice(0, 150).map((s) => (
          <article className="schoolcard" key={s.id}>
            <div className="school-icon">
              <School />
            </div>
            <b>{s.name}</b>
            <small>
              <MapPin size={13} />
              {s.block}, {s.district}
            </small>
            <small>UDISE: {s.udiseCode}</small>
          </article>
        ))}
      </div>
      {filtered.length > 150 && (
        <p className="hint">
          Showing first 150 matches. Narrow your search to find a school.
        </p>
      )}
      {filtered.length === 0 && (
        <div className="empty">
          No verified government school records are published yet for this
          selection. Import the official directory in the admin workspace.
        </div>
      )}
      <footer>
        SchoolTruth · Public data should be sourced, dated and independently
        verifiable.
      </footer>
    </main>
  );
}

function Shell({ user, logout, base }) {
  const R = user.role;
  const navs = {
    STUDENT: [
      ["Home", "", Home],
      ["Submit observation", "/submit", FilePlus],
      ["My observations", "/reports", ClipboardCheck],
      ["School projects", "/projects", Wallet],
    ],
    TEACHER: [
      ["Home", "", Home],
      ["Submit observation", "/submit", FilePlus],
      ["School observations", "/reports", ClipboardCheck],
      ["School projects", "/projects", Wallet],
    ],
    ADMIN: [
      ["Overview", "", LayoutDashboard],
      ["Teacher verification", "/teachers", UserCheck],
      ["Schools", "/schools", School],
      ["Complaint review", "/reports", ClipboardCheck],
      ["Fund & projects", "/projects", Wallet],
      ["District intelligence", "/districts", BarChart3],
      ["AI alerts", "/alerts", Activity],
      ["Audit log", "/audit", Clock],
    ],
  }[R];
  const homeEl =
    R === "ADMIN" ? (
      <Dashboard user={user} />
    ) : R === "TEACHER" ? (
      <TeacherHome user={user} />
    ) : (
      <StudentHome user={user} />
    );
  return (
    <BaseCtx.Provider value={base}>
      <div className="app">
        <aside className="sidebar">
          <Link to={base} className="brand">
            <ShieldCheck /> SchoolTruth
          </Link>
          <div className="navlabel">
            {ROLE_INFO[R].label.toUpperCase()} SECTION
          </div>
          {navs.map(([n, p, I]) => (
            <NavLink
              key={p}
              to={base + p}
              end={p === ""}
              className={({ isActive }) =>
                `navitem${isActive ? " active" : ""}`
              }
            >
              <I size={18} />
              {n}
            </NavLink>
          ))}
          <div className="sidebottom">
            <div className="avatar">{user.name[0]}</div>
            <div className="user-meta">
              <b>{user.name}</b>
              <small>{ROLE_INFO[R].label}</small>
            </div>
            <button className="iconbtn" onClick={logout} title="Sign out">
              <LogOut size={17} />
            </button>
          </div>
        </aside>
        <main className="content">
          <header className="mobilehead">
            <b>SchoolTruth</b>
            <button onClick={logout}>Sign out</button>
          </header>
          <Routes>
            <Route path="/" element={homeEl} />
            <Route path="/schools" element={<Schools />} />
            <Route path="/schools/:id" element={<SchoolDetail user={user} />} />
            <Route
              path="/reports"
              element={
                R === "ADMIN" ? <ComplaintQueue /> : <Reports user={user} />
              }
            />
            <Route path="/projects" element={<Projects user={user} />} />
            <Route
              path="/districts"
              element={
                R === "STUDENT" ? (
                  <Navigate to={base} replace />
                ) : (
                  <DistrictIntelligence user={user} />
                )
              }
            />
            <Route
              path="/submit"
              element={
                R === "ADMIN" ? (
                  <Navigate to={`${base}/reports`} replace />
                ) : (
                  <Submit user={user} />
                )
              }
            />
            <Route
              path="/teachers"
              element={
                R === "ADMIN" ? (
                  <TeacherApprovalsPage />
                ) : (
                  <Navigate to={base} replace />
                )
              }
            />
            <Route
              path="/students"
              element={
                R === "ADMIN" ? (
                  <StudentsPage />
                ) : (
                  <Navigate to={base} replace />
                )
              }
            />
            <Route
              path="/alerts"
              element={
                R === "ADMIN" ? <Alerts /> : <Navigate to={base} replace />
              }
            />
            <Route
              path="/audit"
              element={
                R === "ADMIN" ? <Audit /> : <Navigate to={base} replace />
              }
            />
            <Route path="*" element={<Navigate to={base} replace />} />
          </Routes>
        </main>
      </div>
    </BaseCtx.Provider>
  );
}

const ODISHA_DISTRICTS = [
  "Angul",
  "Balangir",
  "Balasore",
  "Bargarh",
  "Bhadrak",
  "Boudh",
  "Cuttack",
  "Deogarh",
  "Dhenkanal",
  "Gajapati",
  "Ganjam",
  "Jagatsinghpur",
  "Jajpur",
  "Jharsuguda",
  "Kalahandi",
  "Kandhamal",
  "Kendrapara",
  "Keonjhar",
  "Khordha",
  "Koraput",
  "Malkangiri",
  "Mayurbhanj",
  "Nabarangpur",
  "Nuapada",
  "Puri",
  "Rayagada",
  "Sambalpur",
  "Subarnapur",
  "Sundargarh",
  "Nayagarh",
];
function DistrictIntelligence({ user }) {
  const [schools, setSchools] = useState([]),
    [projects, setProjects] = useState([]),
    [reports, setReports] = useState([]),
    [district, setDistrict] = useState("All districts"),
    [err, setErr] = useState("");
  useEffect(() => {
    api("/schools")
      .then(setSchools)
      .catch((e) => setErr(e.message));
    api("/projects")
      .then(setProjects)
      .catch((e) => setErr(e.message));
    api("/reports")
      .then(setReports)
      .catch((e) => setErr(e.message));
  }, []);
  const norm = (x) =>
    String(x || "")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
  const rows = ODISHA_DISTRICTS.map((name) => {
    const ss = schools.filter(
      (s) =>
        norm(s.district) === norm(name) && s.managementType === "GOVERNMENT",
    );
    const pp = projects.filter((p) => norm(p.school?.district) === norm(name));
    const rr = reports.filter((r) => norm(r.school?.district) === norm(name));
    const flagged = pp.filter(
      (p) => Number(p.aiAnalysis?.riskScore || 0) >= 0.3,
    ).length;
    const high = pp.filter((p) => p.aiAnalysis?.riskLevel === "HIGH").length;
    return {
      district: name,
      schools: ss.length,
      projects: pp.length,
      flagged,
      high,
      reports: rr.length,
      open: rr.filter(
        (r) => !["VERIFIED", "REJECTED", "RESOLVED"].includes(r.status),
      ).length,
    };
  });
  const shown = rows.filter(
    (r) => district === "All districts" || r.district === district,
  );
  const total = (key) => shown.reduce((a, r) => a + r[key], 0);
  const chartRows = [...shown].sort((a, b) => b.flagged - a.flagged);
  const isAdmin = user.role === "ADMIN";
  return (
    <>
      <Header
        title="Odisha district intelligence"
        sub="A statewide view of registered schools, public reports and project discrepancy indicators. Indicators are leads for review, not findings of corruption."
      />
      {err && <div className="error">{err}</div>}
      <div className="district-controls">
        <label>
          District
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
          >
            <option>All districts</option>
            {ODISHA_DISTRICTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <span>District coverage: 30 administrative districts · Odisha</span>
      </div>
      <div className="statgrid">
        <div className="stat">
          <div className="stat-icon">
            <School />
          </div>
          <small>Government school records</small>
          <strong>{total("schools")}</strong>
        </div>
        <div className="stat">
          <div className="stat-icon">
            <Wallet />
          </div>
          <small>Project records</small>
          <strong>{total("projects")}</strong>
        </div>
        <div className="stat">
          <div className="stat-icon">
            <AlertTriangle />
          </div>
          <small>Projects flagged for review</small>
          <strong>{total("flagged")}</strong>
        </div>
        <div className="stat">
          <div className="stat-icon">
            <ClipboardCheck />
          </div>
          <small>Open school reports</small>
          <strong>{total("open")}</strong>
        </div>
      </div>
      <div className="sectionhead">
        <div>
          <h2>District-wise potential irregularity indicators</h2>
          <p>Count of project records with rule-based risk score ≥ 30%</p>
        </div>
      </div>
      <div className="chart-card">
        <ResponsiveContainer
          width="100%"
          height={Math.max(380, shown.length * 27)}
        >
          <BarChart
            data={chartRows}
            layout="vertical"
            margin={{ top: 5, right: 25, left: 15, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} />
            <YAxis
              type="category"
              dataKey="district"
              width={110}
              tick={{ fontSize: 11 }}
            />
            <Tooltip />
            <Bar
              dataKey="flagged"
              name="Flagged project records"
              fill="#c58a2b"
              radius={[0, 5, 5, 0]}
            />
            <Bar
              dataKey="high"
              name="High-risk project records"
              fill="#315d49"
              radius={[0, 5, 5, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sectionhead">
        <div>
          <h2>Government school directory coverage</h2>
          <p>
            Only records imported and identified as government schools should be
            counted as government-school coverage
          </p>
        </div>
      </div>
      <div className="chart-card">
        <ResponsiveContainer
          width="100%"
          height={Math.max(380, shown.length * 27)}
        >
          <BarChart
            data={shown}
            layout="vertical"
            margin={{ top: 5, right: 25, left: 15, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} />
            <YAxis
              type="category"
              dataKey="district"
              width={110}
              tick={{ fontSize: 11 }}
            />
            <Tooltip />
            <Bar
              dataKey="schools"
              name="Government school records"
              fill="#287653"
              radius={[0, 5, 5, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sectionhead">
        <div>
          <h2>District register</h2>
          <p>
            Counts reflect this installation's loaded records, not the total
            number of schools or actual corruption incidence
          </p>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>District</th>
              <th>School records</th>
              <th>Projects</th>
              <th>Flagged</th>
              <th>High risk</th>
              <th>Reports</th>
              <th>Open</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.district}>
                <td>
                  <b>{r.district}</b>
                </td>
                <td>{r.schools}</td>
                <td>{r.projects}</td>
                <td>{r.flagged}</td>
                <td>{r.high}</td>
                <td>{r.reports}</td>
                <td>{r.open}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="notice district-note">
        <AlertTriangle size={18} />
        <span>
          <b>Important: this is not a corruption ranking.</b>
          <small>
            A flagged record means configured rules found a discrepancy worth
            checking. It does not prove theft, bribery or misconduct. Districts
            with no loaded records show zero recorded indicators, not zero
            corruption. Do not publicly identify or accuse individuals without
            verified findings.
          </small>
        </span>
      </div>
      {isAdmin && (
        <div className="sectionhead">
          <div>
            <h2>Load official school directory</h2>
            <p>
              Import verified UDISE+ / Odisha government school records through
              the admin bulk-import API. See the README for the JSON format and
              data-source guidance.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

function Dashboard({ user }) {
  const base = useBase();
  const [data, setData] = useState(null),
    [reports, setReports] = useState([]),
    [schools, setSchools] = useState([]),
    [projects, setProjects] = useState([]),
    [err, setErr] = useState("");
  useEffect(() => {
    api("/schools")
      .then(setSchools)
      .catch((e) => setErr(e.message));
    api("/reports")
      .then(setReports)
      .catch((e) => setErr(e.message));
    if (user.role === "ADMIN") {
      api("/admin/dashboard")
        .then(setData)
        .catch((e) => setErr(e.message));
      api("/projects")
        .then(setProjects)
        .catch(() => {});
    }
  }, []);
  const counts = [
    ["Schools", data?.schools ?? schools.length, School],
    ["Reports", data?.reports ?? reports.length, ClipboardCheck],
    [
      "Pending review",
      data?.pending ??
        reports.filter(
          (r) => !["VERIFIED", "REJECTED", "RESOLVED"].includes(r.status),
        ).length,
      Clock,
    ],
    [
      "Resolved",
      data?.resolved ?? reports.filter((r) => r.status === "RESOLVED").length,
      CheckCircle,
    ],
    ...(data && data.overdue !== undefined
      ? [["Overdue", data.overdue, AlertTriangle]]
      : []),
  ];
  const baProjects = projects.filter((p) =>
    p.evidence?.some((e) => e.fileUrl && !/\.pdf$/i.test(e.fileUrl)),
  );
  return (
    <>
      <Header
        title={`Good day, ${user.name.split(" ")[0]}`}
        sub="Here is the latest view of school infrastructure reporting."
      />
      <div className="statgrid">
        {counts.map(([n, v, I]) => (
          <div className="stat" key={n}>
            <div className="stat-icon">
              <I />
            </div>
            <small>{n}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
      {user.role === "ADMIN" && <PendingTeachersPanel />}
      {user.role === "ADMIN" && baProjects.length > 0 && (
        <>
          <div className="sectionhead">
            <div>
              <h2>Before &amp; After project comparisons</h2>
              <p>
                Review Before, During, and After ground evidence across
                government projects
              </p>
            </div>
            <Link className="textlink" to={`${base}/projects`}>
              Open projects →
            </Link>
          </div>
          <div className="ba-dash-grid">
            {baProjects.slice(0, 4).map((p) => (
              <article className="report-card" key={p.id}>
                <div className="report-top">
                  <span className="pill">
                    {p.category.replaceAll("_", " ")}
                  </span>
                  <VerificationBadge status={p.verificationStatus} />
                </div>
                <h3>{p.title}</h3>
                <small>
                  {p.school?.name} · {p.school?.district}
                </small>
                <BeforeAfterComparison project={p} compact />
              </article>
            ))}
          </div>
        </>
      )}
      <div className="sectionhead">
        <div>
          <h2>Recent observations</h2>
          <p>Latest submissions and review status</p>
        </div>
        <Link className="textlink" to={`${base}/reports`}>
          View all →
        </Link>
      </div>
      <ReportTable reports={reports.slice(0, 6)} />
      <div className="sectionhead">
        <div>
          <h2>Schools in your workspace</h2>
          <p>Browse school infrastructure profiles</p>
        </div>
        <Link className="textlink" to={`${base}/schools`}>
          View schools →
        </Link>
      </div>
      <div className="schoolgrid">
        {schools.slice(0, 3).map((s) => (
          <SchoolCard key={s.id} school={s} />
        ))}
      </div>
      {schools.length === 0 && (
        <div className="empty dashboard-school-empty">
          No school records are loaded yet. Import the included Odisha register
          to populate the school list. Records without verified management
          classification remain marked unverified.{" "}
          <Link className="textlink" to={`${base}/schools`}>
            Open school register →
          </Link>
        </div>
      )}
    </>
  );
}
function SchoolCard({ school }) {
  const base = useBase();
  return (
    <Link to={`${base}/schools/${school.id}`} className="schoolcard">
      <div className="school-icon">
        <School />
      </div>
      <b>{school.name}</b>
      <small>
        <MapPin size={13} /> {school.village}, {school.district}
      </small>
      <small>
        {school.managementType === "GOVERNMENT"
          ? "Government school"
          : "Management type unverified"}
      </small>
      <span className="textlink">View profile →</span>
    </Link>
  );
}
function Schools() {
  const base = useBase();
  const [schools, setSchools] = useState([]),
    [q, setQ] = useState(""),
    [district, setDistrict] = useState("All districts"),
    [management, setManagement] = useState("ALL"),
    [page, setPage] = useState(1),
    [loading, setLoading] = useState(true),
    [err, setErr] = useState("");
  const pageSize = 50;
  useEffect(() => {
    let active = true;
    api("/schools")
      .then((rows) => {
        if (active) setSchools(Array.isArray(rows) ? rows : []);
      })
      .catch((e) => {
        if (active) setErr(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const districts = [
    ...new Set(schools.map((s) => s.district).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  const term = q.trim().toLowerCase();
  const filtered = schools.filter(
    (s) =>
      (district === "All districts" || s.district === district) &&
      (management === "ALL" || s.managementType === management) &&
      [s.name, s.udiseCode, s.district, s.block, s.village].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(term),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)),
    safePage = Math.min(page, pages),
    visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => {
    setPage(1);
  }, [q, district, management]);
  return (
    <>
      <Header
        title="Schools"
        sub="Browse the school register, search by name or UDISE code, and inspect each school's infrastructure profile."
      />
      <div className="school-list-toolbar">
        <input
          className="search"
          aria-label="Search schools"
          placeholder="Search name, UDISE code, block or village…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          aria-label="Filter by district"
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
        >
          <option>All districts</option>
          {districts.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <select
          aria-label="Filter by management type"
          value={management}
          onChange={(e) => setManagement(e.target.value)}
        >
          <option value="ALL">All management types</option>
          <option value="GOVERNMENT">Government</option>
          <option value="UNVERIFIED">Unverified</option>
        </select>
      </div>
      <div className="school-list-summary">
        <b>{filtered.length.toLocaleString()} schools</b>
        <span>
          {schools.length.toLocaleString()} records loaded · Page {safePage} of{" "}
          {pages}
        </span>
      </div>
      {loading && <div className="empty">Loading school register…</div>}
      {err && (
        <div className="error">
          {err}
          <p>
            Check that the backend is running and that the school register has
            been imported.
          </p>
        </div>
      )}
      {!loading && !err && filtered.length === 0 && (
        <div className="empty">
          {schools.length === 0
            ? "No school records are in the database yet. An administrator can import the included 4,000-row Odisha register; its management type remains UNVERIFIED until checked against an authoritative source."
            : "No schools match these filters. Try another search or district."}
        </div>
      )}
      {!loading && !err && visible.length > 0 && (
        <div className="table-wrap school-register">
          <table>
            <thead>
              <tr>
                <th>School name</th>
                <th>UDISE code</th>
                <th>District</th>
                <th>Block</th>
                <th>Management</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => (
                <tr key={s.id}>
                  <td>
                    <b>{s.name}</b>
                  </td>
                  <td>{s.udiseCode}</td>
                  <td>{s.district}</td>
                  <td>{s.block || "—"}</td>
                  <td>
                    <span
                      className={`pill ${s.managementType === "GOVERNMENT" ? "verified" : "unverified"}`}
                    >
                      {s.managementType === "GOVERNMENT"
                        ? "Government"
                        : "Unverified"}
                    </span>
                  </td>
                  <td>
                    <Link className="textlink" to={`${base}/schools/${s.id}`}>
                      View profile →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!loading && filtered.length > pageSize && (
        <div className="school-pagination">
          <button
            className="btn"
            disabled={safePage === 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>
            Showing {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filtered.length)} of{" "}
            {filtered.length.toLocaleString()}
          </span>
          <button
            className="btn"
            disabled={safePage === pages}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
function SchoolDetail({ user }) {
  const base = useBase();
  const { id } = useParams(),
    [school, setSchool] = useState(null),
    [reports, setReports] = useState([]);
  useEffect(() => {
    api(`/schools/${id}`).then(setSchool);
    api("/reports").then((r) => setReports(r.filter((x) => x.schoolId === id)));
  }, [id]);
  if (!school) return <div className="center">Loading school…</div>;
  return (
    <>
      <Header
        title={school.name}
        sub={`${school.village}, ${school.block}, ${school.district}, Odisha · UDISE ${school.udiseCode}`}
      />
      <div className="facility-grid">
        {school.infrastructure.map((f) => (
          <div className="facility" key={f.id}>
            <small>{f.facilityType.replaceAll("_", " ")}</small>
            <b>
              {f.reportedQuantity}{" "}
              <span>{f.reportedCondition.toLowerCase()}</span>
            </b>
            <em>Officially reported record</em>
          </div>
        ))}
      </div>
      <div className="sectionhead">
        <div>
          <h2>Recent school observations</h2>
          <p>Reports associated with this school</p>
        </div>
        {user.role !== "ADMIN" && (
          <Link className="btn primary" to={`${base}/submit`}>
            Submit observation
          </Link>
        )}
      </div>
      <ReportTable reports={reports} />
    </>
  );
}
function Submit({ user }) {
  const [schools, setSchools] = useState([]),
    [schoolId, setSchoolId] = useState(user.schoolId || ""),
    [facility, setFacility] = useState("DRINKING_WATER"),
    [condition, setCondition] = useState("NOT_FUNCTIONAL"),
    [description, setDescription] = useState(""),
    [images, setImages] = useState([]),
    [stages, setStages] = useState([]),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api("/schools").then((s) => {
      const allowed =
        user.role === "ADMIN" ? s : s.filter((x) => x.id === user.schoolId);
      setSchools(allowed);
      if (!schoolId && allowed[0]) setSchoolId(allowed[0].id);
    });
  }, []);
  function onFilesChange(next) {
    setImages(next);
    setStages((prev) => next.map((_, i) => prev[i] || "BEFORE"));
  }
  function onStageChange(i, val) {
    setStages((prev) => prev.map((s, idx) => (idx === i ? val : s)));
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("schoolId", schoolId);
      fd.append("description", description);
      fd.append("observedCondition", condition);
      const f = schools
        .find((s) => s.id === schoolId)
        ?.infrastructure?.find((x) => x.facilityType === facility);
      if (f) fd.append("infrastructureId", f.id);
      images.forEach((img) => fd.append("images", img));
      if (images.length) fd.append("stages", JSON.stringify(stages));
      const result = await api("/reports", { method: "POST", body: fd });
      setMsg(
        `Report submitted successfully with ${result.evidence?.length || 0} image(s). Reference: ${result.id.slice(0, 8)}. ${result.aiAnalysis ? "AI analysis completed." : "AI service is unavailable; report saved for review."}`,
      );
      setDescription("");
      setImages([]);
      setStages([]);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title="Submit an observation"
        sub="Share an evidence-based observation about a school facility."
      />
      {user.role === "STUDENT" && (
        <div className="notice slim anon-note">
          <span>
            <b>Your name stays hidden</b>
            <small>
              Teachers and administrators see your report as coming from an
              anonymous student. Do not put your name or other identifying
              details in the description or photo.
            </small>
          </span>
        </div>
      )}
      <form className="form-card" onSubmit={submit}>
        <label>
          School
          <select
            required
            value={schoolId}
            onChange={(e) => setSchoolId(e.target.value)}
          >
            {schools.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Infrastructure category
          <select
            value={facility}
            onChange={(e) => setFacility(e.target.value)}
          >
            {[
              "CLASSROOM",
              "TOILET",
              "DRINKING_WATER",
              "ELECTRICITY",
              "PLAYGROUND",
              "BOUNDARY_WALL",
              "LIBRARY",
              "COMPUTER_LAB",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Observed condition
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
          >
            {[
              "FUNCTIONAL",
              "NOT_FUNCTIONAL",
              "DAMAGED",
              "PARTIALLY_FUNCTIONAL",
              "NOT_AVAILABLE",
              "NEEDS_INSPECTION",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Description
          <textarea
            required
            minLength="10"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what you observed. Avoid naming or accusing individuals."
          />
        </label>
        <label>
          Photographic evidence (up to 6 images · JPG, PNG, WebP; max 5 MB each)
          <MultiFilePicker
            files={images}
            onChange={onFilesChange}
            stages={stages}
            onStageChange={onStageChange}
            showStages
            max={6}
          />
        </label>
        <p className="hint">
          Do not upload photographs showing children's faces, personal
          documents, or sensitive personal information. Student submissions
          should be teacher-supervised.
        </p>
        {msg && (
          <div className={msg.includes("successfully") ? "success" : "error"}>
            {msg}
          </div>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? "Submitting…" : "Submit for review"}
        </button>
      </form>
    </>
  );
}

function Projects({ user }) {
  const [rows, setRows] = useState([]),
    [schools, setSchools] = useState([]),
    [err, setErr] = useState(""),
    [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    schoolId: "",
    title: "",
    category: "TOILET",
    description: "",
    contractorName: "",
    sanctionedAmount: "",
    releasedAmount: "",
    reportedExpenditure: "",
    reportedProgress: "0",
    observedProgress: "0",
    dueDate: "",
  });
  const [doc, setDoc] = useState(null),
    [auto, setAuto] = useState({}),
    [scanning, setScanning] = useState(false),
    [ocr, setOcr] = useState(""),
    [evidence, setEvidence] = useState({}),
    [investigation, setInvestigation] = useState({}),
    [projVerify, setProjVerify] = useState({});
  const admin = user.role === "ADMIN";
  const load = () =>
    api("/projects")
      .then(setRows)
      .catch((e) => setErr(e.message));
  useEffect(() => {
    load();
    api("/schools")
      .then((s) => {
        setSchools(s);
        if (s[0]) setForm((f) => ({ ...f, schoolId: f.schoolId || s[0].id }));
      })
      .catch((e) => setErr(e.message));
  }, []);
  const change = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setAuto((a) => {
      if (!a[k]) return a;
      const n = { ...a };
      delete n[k];
      return n;
    });
  };
  const tag = (k) =>
    auto[k] ? (
      <em
        className={`auto-badge ${auto[k].confidence}`}
        title={`Read from: ${auto[k].source}`}
      >
        {auto[k].confidence === "high" ? "from scan" : "from scan · check"}
      </em>
    ) : null;
  const mark = (k) => (auto[k] ? "auto-filled" : "");
  async function create(e) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await api("/projects", { method: "POST", body: JSON.stringify(form) });
      setMsg("Project record created and risk analysis generated.");
      setAuto({});
      setForm((f) => ({
        ...f,
        title: "",
        description: "",
        contractorName: "",
        sanctionedAmount: "",
        releasedAmount: "",
        reportedExpenditure: "",
        reportedProgress: "0",
        observedProgress: "0",
      }));
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  function applyScan(r) {
    const f = r.fields || {},
      nf = {},
      marks = {},
      filled = [],
      kept = [];
    const names = {
      sanctionedAmount: "Sanctioned amount",
      releasedAmount: "Released amount",
      reportedExpenditure: "Reported expenditure",
      reportedProgress: "Reported progress",
      contractorName: "Contractor",
      dueDate: "Completion date",
      title: "Project title",
      description: "Description",
      category: "Category",
    };
    const free = (k) => form[k] === "" || form[k] === "0" || !!auto[k];
    for (const k of Object.keys(names)) {
      const d = f[k];
      if (!d) continue;
      if (k === "category" || free(k)) {
        nf[k] = String(d.value);
        marks[k] = d;
        filled.push(names[k]);
      } else kept.push(names[k]);
    }
    if (r.school && schools.some((s) => s.id === r.school.id)) {
      nf.schoolId = r.school.id;
      marks.schoolId = {
        confidence: "high",
        source: `UDISE code ${r.school.udiseCode} matched ${r.school.name}`,
      };
      filled.push("School");
    }
    setForm((x) => ({ ...x, ...nf }));
    setAuto((a) => ({ ...a, ...marks }));
    if (!filled.length && !kept.length) {
      setMsg("");
      setErr(
        "No values could be detected in this document. Check the extracted text, correct it and use Re-detect, or enter the values by hand.",
      );
      return;
    }
    setMsg(
      `Auto-filled ${filled.length} field${filled.length === 1 ? "" : "s"} from the scan: ${filled.join(", ") || "none"}.${kept.length ? ` Kept your existing values for: ${kept.join(", ")}.` : ""} Check every highlighted value against the original document. Observed progress is never read from a document.`,
    );
  }
  async function extract() {
    if (!doc) return setErr("Choose a document image first");
    setErr("");
    setMsg("");
    setScanning(true);
    const fd = new FormData();
    fd.append("document", doc);
    try {
      const r = await api("/projects/ocr/extract", {
        method: "POST",
        body: fd,
      });
      setOcr(r.text || "");
      applyScan(r);
    } catch (e) {
      setErr(e.message);
    } finally {
      setScanning(false);
    }
  }
  async function redetect() {
    setErr("");
    setMsg("");
    setScanning(true);
    try {
      const r = await api("/projects/ocr/parse", {
        method: "POST",
        body: JSON.stringify({ text: ocr }),
      });
      applyScan(r);
    } catch (e) {
      setErr(e.message);
    } finally {
      setScanning(false);
    }
  }
  async function sendEvidence(id) {
    const v = evidence[id] || {};
    if (!v.description || v.description.trim().length < 8)
      return setErr("Add an evidence description (at least 8 characters)");
    const fd = new FormData();
    fd.append("description", v.description);
    fd.append("evidenceType", "GROUND_PHOTO");
    fd.append("stage", v.stage || "DURING");
    (v.files || []).forEach((f) => fd.append("files", f));
    try {
      const res = await api(`/projects/${id}/evidence`, {
        method: "POST",
        body: fd,
      });
      setMsg(
        `Submitted ${res.count || 1} ${v.stage || "DURING"} evidence item(s) for independent verification.`,
      );
      setEvidence((x) => ({ ...x, [id]: {} }));
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  async function verifyEvidence(projectId, evidenceId, decision) {
    const note =
      decision === "APPROVED"
        ? ""
        : (window.prompt(
            "Verification note (optional for rejection / more evidence):",
            "",
          ) ?? null);
    if (note === null) return;
    try {
      await api(`/projects/${projectId}/evidence/${evidenceId}/verify`, {
        method: "POST",
        body: JSON.stringify({ decision, note }),
      });
      setMsg(`Evidence marked as ${decision.replaceAll("_", " ")}.`);
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  async function verifyProject(projectId, decision) {
    const v = projVerify[projectId] || {};
    try {
      await api(`/projects/${projectId}/verify`, {
        method: "POST",
        body: JSON.stringify({ decision, note: v.note || "" }),
      });
      setMsg(
        `Project verification updated to ${decision.replaceAll("_", " ")}.`,
      );
      setProjVerify((x) => ({ ...x, [projectId]: {} }));
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  async function investigate(id) {
    const v = investigation[id] || {};
    if (!v.findings) return setErr("Enter investigation findings");
    try {
      await api(`/projects/${id}/investigations`, {
        method: "POST",
        body: JSON.stringify({
          decision: v.decision || "UNDER_REVIEW",
          findings: v.findings,
          actionTaken: v.actionTaken || "",
        }),
      });
      setMsg("Investigation decision recorded in the audit trail.");
      setInvestigation((x) => ({ ...x, [id]: {} }));
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  return (
    <>
      <Header
        title="Government Fund vs Ground Reality"
        sub="Compare official financial records with school-level progress and evidence. AI flags discrepancies for admin investigation; it does not establish wrongdoing."
      />
      {err && <div className="error">{err}</div>}
      {msg && <div className="success">{msg}</div>}
      {admin && (
        <>
          <div className="sectionhead">
            <div>
              <h2>Scan a document to auto-fill</h2>
              <p>
                Upload a JPG/PNG/WebP scan of a sanction order, work order or
                bill. Detected values fill the form below for you to verify. OCR
                is a draft, not an official validation.
              </p>
            </div>
          </div>
          <div className="form-card">
            <label>
              Government document image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setDoc(e.target.files[0])}
              />
            </label>
            <button
              type="button"
              className="btn primary"
              disabled={scanning}
              onClick={extract}
            >
              {scanning ? "Reading document…" : "Scan and auto-fill form"}
            </button>
            {ocr && (
              <>
                <label>
                  Extracted text: correct any misread characters, then re-detect
                  <textarea
                    rows="8"
                    value={ocr}
                    onChange={(e) => setOcr(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="btn"
                  disabled={scanning}
                  onClick={redetect}
                >
                  Re-detect values from this text
                </button>
              </>
            )}
          </div>
          <div className="sectionhead">
            <div>
              <h2>Create official project record</h2>
              <p>
                Only admins can enter government fund and project records.
                Fields marked "from scan" were read from your document; check
                each against the original.
              </p>
            </div>
          </div>
          <form className="form-card project-form" onSubmit={create}>
            <label className={mark("schoolId")}>
              School{tag("schoolId")}
              <select
                required
                value={form.schoolId}
                onChange={(e) => change("schoolId", e.target.value)}
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.district}
                  </option>
                ))}
              </select>
            </label>
            <label className={mark("title")}>
              Project title{tag("title")}
              <input
                required
                value={form.title}
                onChange={(e) => change("title", e.target.value)}
                placeholder="e.g. School toilet renovation"
              />
            </label>
            <label className={mark("category")}>
              Category{tag("category")}
              <select
                value={form.category}
                onChange={(e) => change("category", e.target.value)}
              >
                {[
                  "CLASSROOM",
                  "TOILET",
                  "DRINKING_WATER",
                  "ELECTRICITY",
                  "BOUNDARY_WALL",
                  "LIBRARY",
                  "COMPUTER_LAB",
                  "PLAYGROUND",
                  "OTHER",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className={mark("description")}>
              Description{tag("description")}
              <textarea
                required
                value={form.description}
                onChange={(e) => change("description", e.target.value)}
              />
            </label>
            <div className="project-fields">
              {[
                ["sanctionedAmount", "Sanctioned amount (₹)"],
                ["releasedAmount", "Released amount (₹)"],
                ["reportedExpenditure", "Reported expenditure (₹)"],
                ["reportedProgress", "Reported progress (%)"],
                ["observedProgress", "Observed progress (%)"],
              ].map(([k, l]) => (
                <label key={k} className={mark(k)}>
                  {l}
                  {tag(k)}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    max={k.includes("Progress") ? "100" : undefined}
                    required={k === "sanctionedAmount"}
                    value={form[k]}
                    onChange={(e) => change(k, e.target.value)}
                  />
                  {k === "observedProgress" && (
                    <small className="hint">
                      Enter only from field evidence, never from a document.
                    </small>
                  )}
                </label>
              ))}
            </div>
            <label className={mark("contractorName")}>
              Contractor / agency{tag("contractorName")}
              <input
                value={form.contractorName}
                onChange={(e) => change("contractorName", e.target.value)}
              />
            </label>
            <label className={mark("dueDate")}>
              Expected completion date{tag("dueDate")}
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => change("dueDate", e.target.value)}
              />
            </label>
            <button className="btn primary">
              Save project and run discrepancy analysis
            </button>
          </form>
        </>
      )}
      <div className="sectionhead">
        <div>
          <h2>Infrastructure projects</h2>
          <p>
            {rows.length} project records · Financial and physical progress
            comparison
          </p>
        </div>
      </div>
      <div className="report-list">
        {rows.map((p) => {
          let signals = [];
          try {
            signals = JSON.parse(p.aiAnalysis?.signals || "[]");
          } catch {}
          return (
            <article className="report-card" key={p.id}>
              <div className="report-top">
                <div className="top-pills">
                  <span className="pill">
                    {p.category.replaceAll("_", " ")}
                  </span>
                  <VerificationBadge status={p.verificationStatus} />
                </div>
                <span
                  className={`status ${(p.aiAnalysis?.riskLevel || "LOW").toLowerCase()}`}
                >
                  {p.aiAnalysis?.riskLevel || "LOW"} RISK ·{" "}
                  {Math.round((p.aiAnalysis?.riskScore || 0) * 100)}%
                </span>
              </div>
              <h3>{p.title}</h3>
              <small>
                {p.school?.name} · {p.school?.district} · {p.status}
              </small>
              <p>{p.description}</p>
              <div className="project-metrics">
                <div>
                  <small>Sanctioned</small>
                  <b>₹{money(p.sanctionedAmount)}</b>
                </div>
                <div>
                  <small>Released</small>
                  <b>₹{money(p.releasedAmount)}</b>
                </div>
                <div>
                  <small>Expenditure</small>
                  <b>₹{money(p.reportedExpenditure)}</b>
                </div>
                <div>
                  <small>Reported / observed</small>
                  <b>
                    {p.reportedProgress}% / {p.observedProgress}%
                  </b>
                </div>
              </div>
              <div className="progress-track">
                <span
                  style={{
                    width: `${Math.max(0, Math.min(100, p.reportedProgress))}%`,
                  }}
                />
              </div>
              <small>Reported progress</small>
              <div className="progress-track observed">
                <span
                  style={{
                    width: `${Math.max(0, Math.min(100, p.observedProgress))}%`,
                  }}
                />
              </div>
              <small>Observed progress</small>
              {signals.length > 0 && (
                <div className="ai-box">
                  <b>AI discrepancy signals</b>
                  {signals.map((s, i) => (
                    <div className="alert-signal" key={i}>
                      <strong>{s.label}</strong>
                      <small>{s.detail}</small>
                    </div>
                  ))}
                  <b>Recommended action</b>
                  <small>{p.aiAnalysis?.recommendedAction}</small>
                </div>
              )}
              <BeforeAfterComparison project={p} />
              {p.evidence?.length > 0 && (
                <div className="evidence-list-block">
                  <b>Submitted evidence ({p.evidence.length})</b>
                  {p.evidence.map((e) => (
                    <div key={e.id} className="evidence-row">
                      {e.fileUrl &&
                        (/\.pdf$/i.test(e.fileUrl) ? (
                          <a
                            className="evidence-pdf"
                            href={asset(e.fileUrl)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            PDF
                          </a>
                        ) : (
                          <img
                            className="evidence-thumb"
                            src={asset(e.fileUrl)}
                            alt={e.description}
                          />
                        ))}
                      <div className="evidence-row-body">
                        <div className="evidence-row-tags">
                          <StageBadge stage={e.stage} />
                          <VerificationBadge status={e.verificationStatus} />
                        </div>
                        <small>
                          {e.description} · {e.submittedBy?.name || "User"} (
                          {e.submittedBy?.role || "USER"})
                        </small>
                        {e.verificationNote && (
                          <small className="hint">
                            Verification note: {e.verificationNote}
                          </small>
                        )}
                        {admin &&
                          (e.submittedBy?.id === user.id ? (
                            <small className="hint">
                              Submitted by you — independent reviewer required
                            </small>
                          ) : (
                            <div className="actions inline-actions">
                              {e.verificationStatus !== "APPROVED" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    verifyEvidence(p.id, e.id, "APPROVED")
                                  }
                                >
                                  Approve
                                </button>
                              )}
                              {e.verificationStatus !==
                                "NEEDS_MORE_EVIDENCE" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    verifyEvidence(
                                      p.id,
                                      e.id,
                                      "NEEDS_MORE_EVIDENCE",
                                    )
                                  }
                                >
                                  Request more
                                </button>
                              )}
                              {e.verificationStatus !== "REJECTED" && (
                                <button
                                  type="button"
                                  className="danger"
                                  onClick={() =>
                                    verifyEvidence(p.id, e.id, "REJECTED")
                                  }
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {p.milestones?.length > 0 && (
                <div className="milestone-list">
                  <b>Milestones</b>
                  {p.milestones.map((m) => (
                    <small key={m.id}>
                      {m.title}: expected {m.expectedProgress}% · actual{" "}
                      {m.actualProgress}%
                    </small>
                  ))}
                </div>
              )}
              {p.investigations?.length > 0 && (
                <div className="milestone-list">
                  <b>Investigation history</b>
                  {p.investigations.map((i) => (
                    <small key={i.id}>
                      {i.decision}: {i.findings} · {i.admin?.name}
                    </small>
                  ))}
                </div>
              )}
              {user.role === "TEACHER" && (
                <>
                  <div className="sectionhead">
                    <div>
                      <h2>Submit ground evidence</h2>
                      <p>
                        Upload multiple photos or PDFs categorised as Before,
                        During, or After.
                      </p>
                    </div>
                  </div>
                  <div className="evidence-submit">
                    <select
                      value={evidence[p.id]?.stage || "DURING"}
                      onChange={(e) =>
                        setEvidence((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], stage: e.target.value },
                        }))
                      }
                    >
                      {STAGES.map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <textarea
                      placeholder="Describe what you observed on site (at least 8 characters)"
                      value={evidence[p.id]?.description || ""}
                      onChange={(e) =>
                        setEvidence((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], description: e.target.value },
                        }))
                      }
                    />
                    <MultiFilePicker
                      files={evidence[p.id]?.files || []}
                      onChange={(files) =>
                        setEvidence((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], files },
                        }))
                      }
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      max={8}
                    />
                    <button
                      type="button"
                      className="btn"
                      onClick={() => sendEvidence(p.id)}
                    >
                      Submit evidence
                    </button>
                  </div>
                </>
              )}
              {admin && (
                <>
                  <div className="sectionhead">
                    <div>
                      <h2>Independent project verification &amp; approval</h2>
                      <p>
                        Approve this project once its Before / During / After
                        ground evidence is verified.
                      </p>
                    </div>
                  </div>
                  <div className="evidence-submit">
                    <input
                      placeholder="Verification remarks (optional)"
                      value={projVerify[p.id]?.note || ""}
                      onChange={(e) =>
                        setProjVerify((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], note: e.target.value },
                        }))
                      }
                    />
                    <div className="actions">
                      <button
                        type="button"
                        onClick={() => verifyProject(p.id, "APPROVED")}
                      >
                        Approve project
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          verifyProject(p.id, "NEEDS_MORE_EVIDENCE")
                        }
                      >
                        Request more evidence
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={() => verifyProject(p.id, "DISPUTED")}
                      >
                        Mark disputed
                      </button>
                    </div>
                  </div>
                  <div className="sectionhead">
                    <div>
                      <h2>Admin investigation</h2>
                      <p>
                        Record findings and the next action. This creates an
                        auditable record.
                      </p>
                    </div>
                  </div>
                  <div className="evidence-submit">
                    <select
                      value={investigation[p.id]?.decision || "UNDER_REVIEW"}
                      onChange={(e) =>
                        setInvestigation((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], decision: e.target.value },
                        }))
                      }
                    >
                      <option>UNDER_REVIEW</option>
                      <option>DISCREPANCY_CONFIRMED</option>
                      <option>NO_DISCREPANCY_FOUND</option>
                      <option>REFERRED_FOR_SITE_INSPECTION</option>
                      <option>CLOSED</option>
                    </select>
                    <textarea
                      placeholder="Investigation findings (required)"
                      value={investigation[p.id]?.findings || ""}
                      onChange={(e) =>
                        setInvestigation((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], findings: e.target.value },
                        }))
                      }
                    />
                    <input
                      placeholder="Action taken / next step"
                      value={investigation[p.id]?.actionTaken || ""}
                      onChange={(e) =>
                        setInvestigation((x) => ({
                          ...x,
                          [p.id]: { ...x[p.id], actionTaken: e.target.value },
                        }))
                      }
                    />
                    <button
                      className="btn primary"
                      onClick={() => investigate(p.id)}
                    >
                      Save investigation
                    </button>
                  </div>
                </>
              )}
            </article>
          );
        })}
        {!rows.length && (
          <div className="empty">No government projects recorded yet.</div>
        )}
      </div>
    </>
  );
}


function Reports({ user }) {
  const [rows, setRows] = useState([]),
    [err, setErr] = useState(""),
    [extra, setExtra] = useState({});
  const load = () =>
    api("/reports")
      .then(setRows)
      .catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);
  async function review(id, decision) {
    const remarks = window.prompt(
      "Add review notes (required for audit trail):",
      "Evidence reviewed",
    );
    if (remarks === null) return;
    try {
      await api(`/reports/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ decision, remarks }),
      });
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  async function resolve(id) {
    try {
      await api(`/reports/${id}/resolve`, { method: "POST" });
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  async function addMore(id) {
    const v = extra[id] || {};
    if (!v.files?.length) return setErr("Select at least one image");
    const fd = new FormData();
    fd.append("stage", v.stage || "AFTER");
    v.files.forEach((f) => fd.append("images", f));
    try {
      await api(`/reports/${id}/evidence`, { method: "POST", body: fd });
      setExtra((x) => ({ ...x, [id]: {} }));
      load();
    } catch (e) {
      setErr(e.message);
    }
  }
  return (
    <>
      <Header
        title={
          user.role === "ADMIN"
            ? "Complaint verification"
            : "Submitted observations"
        }
        sub={
          user.role === "ADMIN"
            ? "Review evidence and AI risk signals, then make the final verification decision."
            : "Track observations submitted by your school or account. Final verification is performed by the admin."
        }
      />
      <div className="report-list">
        {rows.map((r) => (
          <article className="report-card" key={r.id}>
            <div className="report-top">
              <span className="pill">
                {r.infrastructure?.facilityType?.replaceAll("_", " ") ||
                  "Infrastructure"}
              </span>
              <Status status={r.status} />
            </div>
            <h3>{r.school?.name}</h3>
            <p>{r.description}</p>
            <small>
              Submitted by {r.user?.name || "User"} ·{" "}
              {new Date(r.createdAt).toLocaleString()}
            </small>
            {r.sla && (
              <div>
                <SlaBadge sla={r.sla} />
              </div>
            )}
            <EvidenceGallery items={r.evidence || []} />
            {r.aiAnalysis && (
              <div className="ai-box">
                <b>
                  AI risk triage · {r.aiAnalysis.riskLevel || "LOW"} (
                  {Math.round((r.aiAnalysis.anomalyScore || 0) * 100)}%)
                </b>
                <span>
                  {r.aiAnalysis.predictedCategory} · {r.aiAnalysis.damageClass}
                </span>
                <small>{r.aiAnalysis.explanation}</small>
                {user.role === "ADMIN" && (
                  <small>
                    <b>Next step:</b> {r.aiAnalysis.recommendedAction}
                  </small>
                )}
              </div>
            )}
            {user.role !== "ADMIN" &&
              [
                "NEEDS_MORE_EVIDENCE",
                "PENDING_ADMIN_REVIEW",
                "SUBMITTED",
              ].includes(r.status) && (
                <div className="evidence-submit">
                  <small>
                    <b>Add more photos</b>
                  </small>
                  <select
                    value={extra[r.id]?.stage || "AFTER"}
                    onChange={(e) =>
                      setExtra((x) => ({
                        ...x,
                        [r.id]: { ...x[r.id], stage: e.target.value },
                      }))
                    }
                  >
                    <option value="BEFORE">Before</option>
                    <option value="DURING">During</option>
                    <option value="AFTER">After</option>
                  </select>
                  <MultiFilePicker
                    files={extra[r.id]?.files || []}
                    onChange={(files) =>
                      setExtra((x) => ({ ...x, [r.id]: { ...x[r.id], files } }))
                    }
                    max={6}
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => addMore(r.id)}
                  >
                    Upload additional photos
                  </button>
                </div>
              )}
            {user.role === "ADMIN" && (
              <div className="actions">
                {!["VERIFIED", "REJECTED", "RESOLVED"].includes(r.status) && (
                  <>
                    <button onClick={() => review(r.id, "VERIFIED")}>
                      Verify
                    </button>
                    <button onClick={() => review(r.id, "NEEDS_MORE_EVIDENCE")}>
                      Request evidence
                    </button>
                    <button
                      className="danger"
                      onClick={() => review(r.id, "REJECTED")}
                    >
                      Reject
                    </button>
                  </>
                )}
                {r.status === "VERIFIED" && (
                  <button onClick={() => resolve(r.id)}>Mark resolved</button>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
      {err && <div className="error">{err}</div>}
    </>
  );
}

function Alerts() {
  const base = useBase();
  const [items, setItems] = useState([]);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("ALL");

  useEffect(() => {
    Promise.all([
      api("/admin/anomalies").catch(() => []),
      api("/projects/admin/alerts/list").catch(() => [])
    ])
      .then(([reports, projects]) => {
        const reportAlerts = (reports || []).map((r) => ({
          id: `report-${r.id}`,
          kind: "COMPLAINT",
          tag: r.infrastructure?.facilityType?.replaceAll("_", " ") || "Infrastructure",
          title: r.school?.name || "School",
          subtitle: `${r.school?.district || ""} · Submitted by ${r.user?.name || "User"} · ${new Date(r.createdAt).toLocaleString()}`,
          description: r.description,
          riskLevel: r.aiAnalysis?.riskLevel || "LOW",
          score: Number(r.aiAnalysis?.anomalyScore || 0),
          signals: r.aiAnalysis?.signals || "[]",
          recommendedAction: r.aiAnalysis?.recommendedAction || "",
          evidence: r.evidence || [],
          to: `${base}/reports`
        }));

        const projectAlerts = (projects || []).map((p) => ({
          id: `project-${p.id}`,
          kind: "PROJECT",
          tag: p.category?.replaceAll("_", " ") || "Project",
          title: p.title || p.school?.name || "Project",
          subtitle: `${p.school?.name || "School"}${p.school?.district ? ` · ${p.school.district}` : ""} · ${new Date(p.updatedAt || p.createdAt).toLocaleString()}`,
          description: p.description,
          riskLevel: p.aiAnalysis?.riskLevel || "LOW",
          score: Number(p.aiAnalysis?.riskScore || 0),
          signals: p.aiAnalysis?.signals || "[]",
          recommendedAction: p.aiAnalysis?.recommendedAction || "",
          evidence: (p.evidence || []).map((e) => ({ ...e, imageUrl: e.fileUrl })),
          to: `${base}/projects`
        }));

        setItems([...reportAlerts, ...projectAlerts].sort((a, b) => b.score - a.score));
      })
      .catch((e) => setErr(e.message));
  }, [base]);

  const visible = items.filter((item) => filter === "ALL" || item.riskLevel === filter);

  return (
    <>
      <Header
        title="AI risk intelligence"
        sub="Actionable anomaly signals to help admins prioritise field verification. Risk scores are triage indicators, not proof of corruption."
      />
      <div className="statgrid">
        <div className="stat">
          <small>Total flagged items</small>
          <strong>{items.length}</strong>
        </div>
        <div className="stat">
          <small>High risk</small>
          <strong>{items.filter((x) => x.riskLevel === "HIGH").length}</strong>
        </div>
        <div className="stat">
          <small>Medium risk</small>
          <strong>{items.filter((x) => x.riskLevel === "MEDIUM").length}</strong>
        </div>
      </div>
      <div className="sectionhead">
        <div>
          <h2>Investigation queue</h2>
          <p>Each alert explains the trigger and recommended next step</p>
        </div>
        <select className="search" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="ALL">All risk levels</option>
          <option value="HIGH">High risk</option>
          <option value="MEDIUM">Medium risk</option>
          <option value="LOW">Low risk</option>
        </select>
      </div>
      {err && <div className="error">{err}</div>}
      <div className="report-list">
        {visible.map((item) => {
          let signals = [];
          try {
            signals = JSON.parse(item.signals || "[]");
          } catch {}
          return (
            <article className="report-card" key={item.id}>
              <div className="report-top">
                <span className="pill">{item.tag}</span>
                <span className={`status ${item.riskLevel.toLowerCase()}`}>
                  {item.riskLevel} RISK · {Math.round(item.score * 100)}%
                </span>
              </div>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <small>{item.subtitle}</small>
              <div className="ai-box">
                <b>Why this alert was raised</b>
                {signals.map((s, i) => (
                  <div className="alert-signal" key={i}>
                    <strong>{s.label}</strong>
                    <small>{s.detail}</small>
                  </div>
                ))}
                <b>Recommended admin action</b>
                <small>{item.recommendedAction}</small>
              </div>
              {!!item.evidence.length && <EvidenceGallery items={item.evidence} />}
              <div className="actions">
                <Link className="btn" to={item.to}>
                  Open for verification →
                </Link>
              </div>
            </article>
          );
        })}
        {!visible.length && (
          <div className="empty">
            No alerts match this filter. New risk signals appear when reports or projects are flagged.
          </div>
        )}
      </div>
    </>
  );
}
export default App;
