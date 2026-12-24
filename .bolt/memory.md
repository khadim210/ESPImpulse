# Project memory

## Product intent & audience

- Platform name: **ESP Impulse** (formerly "Woluma"; rebranding now 100% complete, including internal code, demo data, and docs)
- Admin/dashboard app: program management, project evaluation workflow, user management, settings/logs
- Key routes: `/dashboard/users` (user CRUD), evaluation page, submissions page, settings pages (statut history, connection history)
- Domain: programs → projects → submissions → evaluations; program_evaluators assigns evaluators per program; `min_evaluations` per program (default 1)
- Audience: admins/managers configuring and reviewing; evaluators scoring assigned projects
- Rapports features: anonymized individual evaluation reports, evaluator PDF download, admin Excel/PDF exports
- User manual (PDF) with support contact and branding

## Brand personality & voice

- UI labels and assistant communication in French
- Quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout; users list/table with avatar + name identity block, responsive columns
- Program editing: modal with tabs; "Désignation des évaluateurs" tab before "Prompt IA"; "Désigner"/"Retirer" toggle
- Edit opens modal "Modifier l'utilisateur"; identity block clickable + keyboard-accessible
- Evaluation page: individual evaluator views + consolidated admin view with averages
- Sidebar sub-tabs grouped under "Évaluations" (desktop + mobile); submission rows with per-evaluator assignment toggles and "X affectés / minimum requis" indicator
- History pages share common admin-page style: counters, search, Excel/PDF exports; connection history includes stats (last 24h, today, distinct users)
- Settings menu hosts history sub-menus; "Historique des connexions" under "Utilisateurs", admin-only
- **Excel export format**: first sheet « Synthese par dossier » — green header block (title, organisme, session, report date, year), ranking by score desc, columns rang/titre/programme/statut/évaluateurs/évaluations/score moyen/moyennes par critère, conditional color scales, autofilters, frozen panes, wrapped headers; second sheet « Detail par evaluateur »

## Decisions, constraints & rationale

- Stack: Vite + React (JSX), Tailwind, hooks, Lucide icons, Supabase — no extra UI packages unless requested (per `.bolt/prompt`)
- **Branding: "ESP Impulse" everywhere** — PDF report headers/footers, filenames, Excel author, site name in settings, text sent to the evaluation AI, manual cover « ESP IMPULSE », demo partner « ESP Impulse Innovation Fund », contact esp@esp.sn
- **Contact domain: `esp@esp.sn` replaces all woluma.com addresses** (user decision); website www.esp.sn in manual
- Default admin email in settings = esp@esp.sn; notification emails sent with sender name "ESP Impulse"
- **Woluma cleanup completed**: internal PDF-generation function and style classes renamed, demo partner renamed, markdown docs updated; typecheck + build pass. Note: a partner already created in the DB keeps its name (editable via Partenaires page)
- Evaluator access enforced by Supabase RLS: assigned evaluators see only their programs' projects
- "Évaluateur" role integrated across user types, dropdowns, filters, permissions
- **Anonymization**: evaluators shown as deterministic pseudonyms "Evaluateur Num-xxx" (stable across reports/exports/PDFs); no name mapping exposed; users list removed from Rapports
- "Désignation des évaluateurs" requires program saved first
- Login history: successful logins logged; logging never blocks login; RLS admin-only read, no direct writes
- Statut history: RLS (read for connected, write admin/manager)
- Full PDF export on Rapports: page 1 = récapitulatif, then per submission → per evaluator detail (anonymized); pagination + footer
- One evaluation per project–evaluator pair (per-criterion scores, comments, recommendation, date); consolidated count + average per project
- Evaluation feature plan (agreed, pending user validation): `project_evaluator_assignments` table (unique project+evaluator, audit fields), writes via secure DB function admin/manager only; 5 phases (DB+RLS; Préparation screen; Rapports screen; nav + permissions `evaluation.prepare`/`evaluation.reports` default admin/manager; coherence checks)
- Builds verified; only harmless chunk-size warnings

## Open questions & assumptions

- Correction of M. FALL's account email pending user approval
- Warning vs. blocking when saving an evaluation from a non-assigned evaluator — pending
- Other dashboard sections beyond users/programs/submissions/evaluation/settings?
- Modal vs. page for editing elsewhere; creation flow unexplored
- Full role taxonomy beyond "Évaluateur" unconfirmed; exact Supabase schema names not fully documented
- Typical evaluators per program/project; real-time vs computed-on-write averages; blind vs visible scores between evaluators
- Remaining multiple-evaluation work (schema migration, RLS, UI split) not started