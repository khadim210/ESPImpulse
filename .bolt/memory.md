# Project memory

## Product intent & audience

- Admin/dashboard app: program management, project evaluation workflow, user management
- Key routes: `/dashboard/users` (user CRUD), evaluation page, submissions page
- Domain: programs → projects → submissions → evaluations; program_evaluators table assigns evaluators per program; `min_evaluations` column exists on programs (default 1)
- Audience: admins/managers configuring and reviewing evaluations; evaluators scoring assigned projects
- New requested features (analysis/planning stage, not yet implemented): "Préparation - Évaluation" submenu (per-submission evaluator assignment from program's evaluator pool, per-program min-evaluations setting, filters incl. partner) and "Rapports Évaluations" submenu (mini dashboard + cross-table scores by criterion × evaluator per submission, filters, export) — both restricted to admin/manager

## Brand personality & voice

- UI labels and assistant communication in French
- Quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout; users list/table with avatar + name identity block, responsive columns (proportional width, min/max); organisation cell wraps long strings
- Program editing: modal with tabs; "Désignation des évaluateurs" tab just before "Prompt IA"; evaluator list with "Désigner"/"Retirer" toggle
- Edit action opens modal "Modifier l'utilisateur"; identity block clickable + keyboard-accessible
- Evaluation page to support individual evaluator views + consolidated admin view with averages
- Planned UI: sidebar sub-tabs grouped under an "Évaluations" menu (desktop + mobile); submission rows with per-evaluator assignment toggles and "X affectés / minimum requis" indicator; reports as cross-tab table with consolidated averages row and Excel/PDF export reusing existing generators

## Decisions, constraints & rationale

- "Désignation des évaluateurs" tab in program edit modal, before "Prompt IA"; programs must be saved before designation available
- Evaluator access enforced by Supabase RLS: assigned evaluators see only projects of their programs; unassigned/non-logged-in users see none
- "Évaluateur" role integrated across user types, dropdowns, filters, role/permissions management
- Stack: Vite + React (JSX), Tailwind, hooks, Lucide icons, Supabase — no extra UI packages unless explicitly requested (per `.bolt/prompt` instructions)
- Fixes verified to compile

### Multiple-evaluation architecture (proposed, partially in place)
- One individual evaluation per project–evaluator pair with per-criterion scores, comments, recommendation, date; consolidated averages stored at project level (count + average already computed) — this part implemented
- DB schema changes still pending for per-submission assignment

### Evaluation feature plan (agreed direction, pending user validation)
- New table `project_evaluator_assignments` (project + evaluator, unique, audit fields); writes via secure DB function, admin/manager only
- 5 phases: (1) DB + RLS, (2) Préparation screen (filters partner → program → status; min-evaluations per program; per-submission assignment panel limited to program evaluators), (3) Rapports screen (mini dashboard: totals, % progress, submissions below threshold, global average; cross-tab; export), (4) navigation + two new permissions `evaluation.prepare`, `evaluation.reports` (default admin/manager), (5) coherence checks (evaluator page reflects per-dossier assignment, exports/averages unchanged, compile check)
- Implementation order validated with user; awaiting go-ahead
- Impact rule: min-evaluations is per-program (user confirmed); per-dossier assignment enforcement at save time is the main open product decision

## Open questions & assumptions

- Blocking vs. warning for an evaluator not assigned to a dossier when saving an evaluation — user decision pending
- Whether other dashboard sections exist beyond users, programs, submissions, evaluation
- Modal vs. page for editing in other parts of the app; creation flow details unexplored
- Full role taxonomy beyond "Évaluateur" not confirmed; exact Supabase schema names not fully documented
- Typical number of evaluators per program/project; real-time vs. computed-on-write averages; whether evaluators see each other's scores (blind vs. visible); per-program vs. global min-evaluations threshold — per-program confirmed by user for this feature
- Multiple-evaluation remaining work (schema migration, RLS policies, UI split) not started