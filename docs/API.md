# API quick reference

Base: `http://localhost:4000/api`

- `POST /auth/login` — `{ "email", "password", "role": "STUDENT|TEACHER|ADMIN" }`; `role` is the sign-in section and must match the account. Pending/rejected teachers get `403` with `code` `PENDING`/`REJECTED`.
- `POST /auth/register` — `{ name, email, password (>=10), role: STUDENT|TEACHER, schoolId, employeeId (teachers) }`. Students are active at once; teachers are `PENDING`. ADMIN is rejected.
- `GET /schools/lookup?q=` — public school search for the sign-up forms (max 20)
- `GET /auth/me` — current user
- `GET /schools` — authorized school list
- `GET /schools/:id` — school + infrastructure
- `POST /reports` — multipart: `schoolId`, `description`, `observedCondition`, optional `infrastructureId`, `image`
- `GET /reports` — reports visible to current role
- `POST /reports/:id/review` — `{ "decision": "VERIFIED|REJECTED|NEEDS_MORE_EVIDENCE", "remarks": "..." }`
- `POST /reports/:id/resolve` — resolve verified report
- `GET /admin/dashboard` — admin summary
- `GET /admin/anomalies` — AI alerts
- `GET /admin/audit-logs` — audit history

All endpoints except health and login/register require `Authorization: Bearer <token>`.


## Role restrictions and verification

- `POST /api/reports`: STUDENT and TEACHER only. ADMIN receives `403`.
- `POST /api/reports/:id/review`: ADMIN only. Decisions: `VERIFIED`, `REJECTED`, `NEEDS_MORE_EVIDENCE`.
- `POST /api/reports/:id/resolve`: ADMIN only; the report must already be `VERIFIED`.
- `GET /api/admin/anomalies`: ADMIN only. Returns reports with multi-signal risk score at or above 0.40, including parsed-signal source data as stored JSON text, risk level, and recommended action.

AI triage signals include official-record mismatch, repeated adverse reports for a facility, perceptual image reuse (when the AI service is available), submission bursts, and missing photo evidence. The model does not declare corruption.


## Government project APIs

All endpoints require JWT authentication unless noted. Admin-only routes are enforced server-side.

- `GET /api/projects` — list projects (admin: all; student/teacher: own school).
- `GET /api/projects/:id` — project details, evidence, milestones, investigation history and AI analysis.
- `POST /api/projects` — admin creates project and triggers discrepancy analysis.
- `PATCH /api/projects/:id` — admin updates financial/project progress fields and reruns analysis.
- `POST /api/projects/:id/evidence` — student/teacher submit ground evidence (multipart `description`, optional `file`, optional `latitude`, `longitude`, `capturedAt`).
- `POST /api/projects/:id/milestones` — admin adds a milestone.
- `POST /api/projects/:id/investigations` — admin records decision, findings and action taken.
- `POST /api/projects/ocr/extract` — admin uploads an image document under `document`; returns OCR draft text requiring manual review.

Risk rules are deterministic heuristics and must not be presented as proof of fraud or corruption.


## Teacher verification (ADMIN only)

- `GET /api/admin/teachers?status=PENDING|APPROVED|REJECTED|ALL` — teacher accounts with school and employee ID.
- `POST /api/admin/teachers/:id/approve` — activate the teacher.
- `POST /api/admin/teachers/:id/reject` — body `{ "reason": "optional" }`; also used to revoke an approved teacher. Effective immediately.
- `GET /api/admin/students` — student accounts.
- `GET /api/admin/pending-count` — `{ teachers: n }`.
