# Project memory

## Product intent & audience

- Admin/dashboard app: program management, project evaluation workflow, user management, settings/logs
- Key routes: `/dashboard/users` (user CRUD), evaluation page, submissions page, settings pages (statut history, connection history)
- Domain: programs → projects → submissions → evaluations; program_evaluators assigns evaluators per program; `min_evaluations` per program (default 1)
- Audience: admins/managers configuring and reviewing; evaluators scoring assigned projects
- Rapports features: anonymized individual evaluation reports and evaluator PDF download

## Brand personality & voice

- UI labels and assistant communication in French
- Quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout; users list/table with avatar + name identity block, responsive columns
- Program editing: modal with tabs; "Désignation des évaluateurs" tab before "Prompt IA"; "Désigner"/"Retirer" toggle
- Edit opens modal "Modifier l'utilisateur"; identity block clickable + keyboard-accessible
- Evaluation page: individual evaluator views + consolidated admin view with averages
- Sidebar sub-tabs grouped under "Évaluations" (desktop + mobile); submission rows with per-evaluator assignment toggles and "X affectés / minimum requis" indicator; reports as cross-tab table with consolidated averages row, Excel/PDF export
- Evaluator sees "Télécharger mon rapport (PDF)" once evaluation saved; own evaluator line shows "Vous (évaluateur)"
- History pages (statuts, connexions) share a common admin-page style: counters, search, Excel/PDF exports; connection-history page includes stats (last 24h, today, distinct users), search by name/email
- Settings menu hosts history sub-menus; "Historique des connexions" sub-menu under "Utilisateurs" (desktop + mobile), admin-only visibility

## Decisions, constraints & rationale

- Stack: Vite + React (JSX), Tailwind, hooks, Lucide icons, Supabase — no extra UI packages unless explicitly requested (per `.bolt/prompt` instructions)
- Evaluator access enforced by Supabase RLS: assigned evaluators see only their programs' projects
- "Évaluateur" role integrated across user types, dropdowns, filters, permissions
- **Anonymization (implemented)**: evaluators shown as deterministic pseudonyms "Evaluateur Num-xxx" (stable across reports, cross-tab, exports, PDFs); no name mapping exposed; users list removed from Rapports
- "Désignation des évaluateurs" requires program saved first
- Fixes verified to compile; build passes (harmless chunk-size warnings only)
- **Login history (implemented)**: each successful login logged (user, email, date, browser); logging never blocks login on failure; DB table with RLS — connection-history table is admin-only read, no direct writes; log starts empty
- Statut history verified working: table RLS (read for connected, write admin/manager)

### Full PDF export (implemented)
- "Export PDF complet" button on Rapports page: page 1 = récapitulatif (submissions, programmes, statuts, nombre d'évaluations, moyenne globale, moyennes par critère); then detail per submission → per evaluator (anonymized code, score global, recommandation, commentaires généraux, scores/commentaires par critère); pagination + footer on all pages

### Multiple-evaluation architecture (partially in place)
- One evaluation per project–evaluator pair (per-criterion scores, comments, recommendation, date); consolidated count + average at project level — implemented; per-submission assignment schema changes pending

### Evaluation feature plan (agreed, pending user validation)
- New `project_evaluator_assignments` table (project + evaluator, unique, audit fields); writes via secure DB function, admin/manager only
- 5 phases: DB+RLS; Préparation screen (partner→program→status filters, per-program min, assignment panel limited to program evaluators); Rapports screen (mini dashboard, cross-tab, export); navigation + permissions `evaluation.prepare`, `evaluation.reports` (default admin/manager); coherence checks — awaiting go-ahead

## Open questions & assumptions

- Correction of M. FALL's account email pending user approval
- Warning vs. blocking when saving an evaluation from a non-assigned evaluator — pending
- Other dashboard sections beyond users/programs/submissions/evaluation/settings?
- Modal vs. page for editing elsewhere; creation flow unexplored
- Full role taxonomy beyond "Évaluateur" unconfirmed; exact Supabase schema names not fully documented
- Typical evaluators per program/project; real-time vs computed-on-write averages; blind vs visible scores between evaluators
- Remaining multiple-evaluation work (schema migration, RLS, UI split) not started