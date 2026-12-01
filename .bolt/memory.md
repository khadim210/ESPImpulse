# Project memory

## Product intent & audience

- Admin/dashboard application with user management at route `/dashboard/users`
- Users are listed in rows with avatar + name and an explicit "Modifier" button
- Likely audience: administrators managing users (CRUD-style workflows)

## Brand personality & voice

- UI labels and assistant communication in French
- Expected quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout pattern with a users list/table view
- Each user row displays avatar + name as identity block
- Edit action opens a modal/dialog titled "Modifier l'utilisateur"
- Identity block (avatar + name) should be clickable and keyboard-accessible, not just the button
- Table columns should be responsive (proportional width with min/max limits), not fixed-width
- Organisation column specifically: proportional width with a maximum cap and readable minimum

## Decisions, constraints & rationale

- Made avatar + name clickable to open the same edit modal as the "Modifier" button, with keyboard support
- Rationale: clicking a user row is a natural expectation; prior implementation only triggered edit via the button
- Switched Organisation column from fixed width to responsive (proportional + max + min) so it adapts to screen size
- Added "Évaluateur" role to user types, creation/modification dropdowns, user filter, and role/permissions management
- Stack: Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons — no extra UI packages unless explicitly requested
- Fixes verified to compile

## Open questions & assumptions

- Assumed the entire app UI is in French based on labels and user communication
- Unknown whether other dashboard sections exist beyond `/dashboard/users`
- Unknown whether edit is always a modal vs. a page in other parts of the app
- Role set includes at least "Évaluateur" and others; full role taxonomy not yet confirmed
- User creation form exists alongside modification; creation flow details not fully explored