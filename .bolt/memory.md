# Project memory

## Product intent & audience

- Admin/dashboard application with program management, project evaluation workflow, and user management
- Key routes: `/dashboard/users` (user CRUD), evaluation page, submissions page
- Core domain: programs → projects → submissions → evaluations; evaluators assigned per program
- Audience: administrators managing users/programs and evaluators scoring assigned projects

## Brand personality & voice

- UI labels and assistant communication in French
- Quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout; users list/table with avatar + name identity block, responsive columns
- Program editing uses a modal with tabs; tab order includes "Désignation des évaluateurs" just before "Prompt IA"
- Evaluator designation tab: list of users with "Évaluateur" role, each with "Désigner"/"Retirer" toggle button
- Edit action opens modal "Modifier l'utilisateur"; identity block clickable and keyboard-accessible
- Table columns responsive (proportional width with min/max), organisation cell wraps long strings

## Decisions, constraints & rationale

- Added "Désignation des évaluateurs" tab in program edit modal, positioned immediately before "Prompt IA"
- New programs must be saved before evaluator designation is available
- Evaluator access enforced by Supabase RLS: assigned evaluators see only projects from their assigned programs on both submissions and evaluation pages; unassigned/non-logged-in users see no projects
- Evaluators can save evaluations through existing evaluation recording flow
- Evaluator designation uses a dedicated DB table/migration (Supabase backend)
- "Évaluateur" role integrated across user types, dropdowns, filters, and role/permissions management
- Avatar + name clickable to open same edit modal as "Modifier" button, with keyboard support
- Organisation column responsive (proportional + max + min) with automatic line wrapping
- Stack: Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons, Supabase — no extra UI packages unless explicitly requested
- Fixes verified to compile

## Open questions & assumptions

- Assumed entire app UI in French based on labels and user communication
- Unknown whether other dashboard sections exist beyond users, programs, submissions, evaluation
- Unknown whether edit is always modal vs. page in other parts of the app
- Role taxonomy includes at least "Évaluateur" and others; full set not yet confirmed
- User creation form exists alongside modification; creation flow details not fully explored
- Exact Supabase table/schema names for designations, programs, projects, submissions, evaluations not fully documented