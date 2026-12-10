# SchoolTruth — Odisha Government School Transparency & Anti-Corruption Intelligence

Evidence-led platform to trace government school project funds, compare reported work with ground observations, receive protected reports, and maintain reviewable investigation and audit trails.

**No placeholder school names, prefilled passwords or fabricated corruption statistics are included.** The database starts empty. Charts show only records actually imported or submitted.

## Modules
- Admin investigation workspace: schools, projects, reports, evidence, risk signals, investigations and audit history.
- Student/teacher reporting: authenticated observations for the user's associated school.
- Public transparency portal: published government-school records and aggregate project/report indicators.
- Odisha district intelligence: all 30 districts; counts remain zero until real records are imported.
- Fund-versus-ground monitoring: sanctioned/released/expenditure values and reported-versus-observed progress.
- Explainable discrepancy triage: review leads only, never automated accusations.

## Requirements
Node.js 18+ and npm. Python 3.10+ is optional for the image utility.

## First-time setup (Windows PowerShell)

### Backend
```powershell
cd SchoolTruth\backend
notepad .env
```
Set a unique long random `JWT_SECRET`. The administrator login is **fixed** and comes only from `.env`:
```env
ADMIN_NAME="SchoolTruth Administrator"
ADMIN_EMAIL="admin@schooltruth.local"
ADMIN_PASSWORD="SchoolTruth@Admin2026"
```
The bundled `.env` ships with these development values — **change `ADMIN_PASSWORD` and `JWT_SECRET` before any real use.** Keep `.env` private. Then:
```powershell
npm install
npx prisma validate
npx prisma generate
npx prisma db push
npm run seed
npm run dev
```
The API (re)creates the fixed administrator from `.env` on every start, so `npm run seed` is optional. No sample schools, students, teachers or cases are created. API health: http://localhost:4000/api/health

### Frontend (new terminal)
```powershell
cd SchoolTruth\frontend
npm install
npm run dev
```
Open http://localhost:5173. Public portal: `/public`.

## Accounts and the three role sections

| Section | URL | How you get in |
|---|---|---|
| Student | `/login/student`, `/signup/student` | Self sign-up (pick your school). Active immediately. |
| Teacher | `/login/teacher`, `/signup/teacher` | Sign up with an employee/service ID. Stays **PENDING** and cannot sign in until the administrator approves it under **Teacher verification**. |
| Administrator | `/login/admin` | Fixed account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. No sign-up; the API refuses to create admins. |

After sign-in everyone lands in their own section (`/student`, `/teacher`, `/admin`) with its own navigation; opening another role's section redirects back. Approving, rejecting or revoking a teacher takes effect immediately, even for tokens already issued, and is written to the audit log. If `ADMIN_EMAIL` is changed, the previous admin row is disabled.

**Student anonymity.** Reports and project evidence submitted by students are anonymous to teachers and the administrator: the API replaces the student's name with "Anonymous student", removes the user id, and hides the student as the actor in the audit log. Only the student who filed a report sees it as theirs. Teacher reports are not anonymous. The database still records who filed each report (needed for "my reports" and abuse checks such as the report-burst rule), so protect database access. Photo metadata (EXIF) and writing style can still identify a person; the submit form warns students about this.

Sign-up needs school records, so import the school register first (below). Students and teachers can only report for the school they chose.

## Import the included Odisha school register
The database starts empty, so the school dashboard and register show zero records until an administrator imports the supplied CSV. The included 4,000-row dataset has UDISE codes, names, districts and blocks, but no village or management-type source field. Its rows are deliberately marked `UNVERIFIED`; do not relabel them as government schools without checking an authoritative register.

After starting the backend and provisioning the administrator, run this from the project root in a second terminal:

```powershell
python scripts/import_odisha_schools.py docs/odisha_school_records_uploaded_4000.csv --email admin@your-organisation.org --password "YOUR_ADMIN_PASSWORD" --source "User-provided Odisha school workbook, worksheet 4000"
```

The import is idempotent by UDISE code. It accepts both `UNVERIFIED` and explicitly verified `GOVERNMENT` rows, preserves the supplied classification, and allows village to be blank. Imported unverified records appear in the authenticated school register and dashboard count, but remain excluded from the public government-school directory and government-school totals until verified.

Official data starting points:
- https://www.udiseplus.gov.in/
- https://rteparadarshi.odisha.gov.in/odisha/general-information
- https://odisha.gov.in/en/about-us/districts

All 30 district categories are included, but this build does not claim the school register is already populated. Verify management category and active status before import.

## Investigation workflow
1. Import verified school directory and official project/fund records.
2. Register sanctioned amount, released amount, expenditure, milestones and official source documents.
3. Students/teachers submit observations and evidence within role-based access.
4. Rules flag mismatches, repeated discrepancies, possible image reuse and unusual spending/progress combinations.
5. An authorised reviewer checks source records and evidence, records reasons and decisions, and tracks corrective action.
6. Audit events preserve the review trail.

Risk scores are not proof of corruption, fraud or misconduct. Do not publicly accuse individuals based on algorithmic flags. Protect complainant identity and student data.

## Production hardening
Before real government use: deploy PostgreSQL, HTTPS, secret management, private object storage, malware scanning, encryption, backups, access reviews, retention policy, child safeguarding controls, independent audit logging, grievance/appeal workflow and formal data-sharing approvals. Never expose raw evidence or reporter identity publicly.

SQLite URL is `file:./dev.db`, resolved relative to `backend/prisma/schema.prisma`. Back up the database before schema changes.

## Odisha school directory import
See `docs/ODISHA_SCHOOL_DATA.md` for the official UDISE+ reference count, source links and import procedure. The user-provided 4,000-row workbook has been integrated as `docs/odisha_school_records_uploaded_4000.csv`. Its rows are marked `UNVERIFIED` because the workbook does not include a management-type field. See `docs/ODISHA_SCHOOL_DATA.md`. Use `scripts/import_odisha_schools.py` to import an authorised official school-level CSV in batches.
\nThe 4,000 uploaded school rows can be imported with `scripts/import_odisha_schools.py`; they will not appear in public government-school totals until their management classification is verified.\n
## Complaint deadlines

Every open complaint has a target date, computed from its status (nothing extra is stored, so no database change is needed):

| Stage | Clock starts | Default target |
| --- | --- | --- |
| Admin decision | complaint submitted | 3 days (HIGH risk), 5 days (MEDIUM), 7 days (LOW) |
| Evidence from reporter | admin clicks "Request evidence" | 7 days |
| Resolution | admin clicks "Verify" | 14 days |

Resolved and rejected complaints have no deadline. A complaint is "Due soon" with under 24 hours left and "Overdue" after the target. Change the day counts in `backend/src/sla.js`, or set `SLA_REVIEW_HIGH_DAYS`, `SLA_REVIEW_MEDIUM_DAYS`, `SLA_REVIEW_LOW_DAYS`, `SLA_EVIDENCE_DAYS` and `SLA_RESOLVE_DAYS` in `backend/.env`. Admins see overdue counts on the Overview and on each queue tab; students and teachers see the next deadline on their own complaints.
