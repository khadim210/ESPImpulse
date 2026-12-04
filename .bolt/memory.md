# Project memory

## Product intent & audience

- Admin/dashboard app: program management, project evaluation workflow, user management
- Key routes: `/dashboard/users` (user CRUD), evaluation page, submissions page
- Domain: programs → projects → submissions → evaluations; program_evaluators table assigns evaluators per program; `min_evaluations` column on programs (default 1, per-program)
- Audience: admins/managers configuring and reviewing evaluations; evaluators scoring assigned projects
- Features implemented (see Rapports): anonymized individual evaluation reports and evaluator PDF download

## Brand personality & voice

- UI labels and assistant communication in French
- Quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout; users list/table with avatar + name identity block, responsive columns; organisation cell wraps long strings
- Program editing: modal with tabs; "Désignation des évaluateurs" tab before "Prompt IA"; evaluator list with "Désigner"/"Retirer" toggle
- Edit action opens modal "Modifier l'utilisateur"; identity block clickable + keyboard-accessible
- Evaluation page: individual evaluator views + consolidated admin view with averages
- Sidebar sub-tabs grouped under "Évaluations" menu (desktop + mobile); submission rows with per-evaluator assignment toggles and "X affectés / minimum requis" indicator; reports as cross-tab table with consolidated averages row and Excel/PDF export
- Evaluator sees "Télécharger mon rapport (PDF)" button once evaluation saved; on own report, evaluator line shows "Vous (évaluateur)"

## Decisions, constraints & rationale

- Stack: Vite + React (JSX), Tailwind, hooks, Lucide icons, Supabase — no extra UI packages unless explicitly requested (per `.bolt/prompt` instructions)
- Evaluator access enforced by Supabase RLS: assigned evaluators see only projects of their programs
- "Évaluateur" role integrated across user types, dropdowns, filters, role/permissions management
- **Anonymization (implemented)**: evaluators displayed as deterministic pseudonyms "Evaluateur Num-xxx" (stable number per evaluator across reports, cross-tab, Excel export, individual PDF); no mapping back to names exposed in reports — utility created for this
- Individual evaluator PDF report: dossier info, per-criterion scores and comments, total score, recommendation, synthesis; downloadable from evaluator interface
- Users list removed from Rapports page (no longer needed due to anonymization)
- "Désignation des évaluateurs" tab: programs must be saved before designation available
- Fixes verified to compile; build passes (only harmless chunk-size warnings)

### Multiple-evaluation architecture (partially in place)
- One individual evaluation per project–evaluator pair with per-criterion scores, comments, recommendation, date; consolidated averages stored at project level (count + average computed) — implemented
- DB schema changes still pending for per-submission assignment

### Evaluation feature plan (agreed direction, pending user validation)
- New table `project_evaluator_assignments` (project + evaluator, unique, audit fields); writes via secure DB function, admin/manager only
- 5 phases: (1) DB + RLS, (2) Préparation screen (filters partner → program → status; per-program min-evaluations; per-submission assignment panel limited to program evaluators), (3) Rapports screen (mini dashboard, cross-tab, export), (4) navigation + permissions `evaluation.prepare`, `evaluation.reports` (default admin/manager), (5) coherence checks
- Implementation order validated with user; awaiting go-ahead

## Open questions & assumptions

- Blocking vs. warning for an evaluator not assigned to a dossier when saving an evaluation — user decision pending
- Whether other dashboard sections exist beyond users, programs, submissions, evaluation
- Modal vs. page for editing elsewhere; creation flow details unexplored
- Full role taxonomy beyond "Évaluateur" not confirmed; exact Supabase schema names not fully documented
- Typical number of evaluators per program/project; real-time vs. computed-on-write averages; blind vs. visible scores between evaluators
- Remaining multiple-evaluation work (schema migration, RLS policies, UI split) not started