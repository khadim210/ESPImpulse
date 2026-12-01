# Project memory

## Product intent & audience

- Admin/dashboard application with user management at route `/dashboard/users`
- Users listed in rows with avatar + name and an explicit "Modifier" button
- Audience: administrators managing users (CRUD-style workflows)

## Brand personality & voice

- UI labels and assistant communication in French
- Quality bar: production-ready, polished, not generic

## Visual design & UX direction

- Dashboard layout with users list/table view
- Each user row: avatar + name as identity block
- Edit action opens a modal/dialog titled "Modifier l'utilisateur"
- Identity block (avatar + name) clickable and keyboard-accessible, not just the button
- Table columns responsive (proportional width with min/max limits), not fixed-width
- Organisation column: proportional width with max cap and readable min; text wraps automatically for long values, including long strings without spaces

## Decisions, constraints & rationale

- Avatar + name clickable to open same edit modal as "Modifier" button, with keyboard support — clicking a row is a natural expectation; prior implementation only triggered edit via button
- Organisation column switched from fixed to responsive (proportional + max + min) to adapt to screen size
- Organisation cell now allows automatic line wrapping; cell keeps max width to prevent table deformation and adapts to smaller screens
- Added "Évaluateur" role to user types, creation/modification dropdowns, user filter, and role/permissions management
- Stack: Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons — no extra UI packages unless explicitly requested
- Fixes verified to compile

## Open questions & assumptions

- Assumed entire app UI in French based on labels and user communication
- Unknown whether other dashboard sections exist beyond `/dashboard/users`
- Unknown whether edit is always modal vs. page in other parts of the app
- Role set includes at least "Évaluateur" and others; full role taxonomy not yet confirmed
- User creation form exists alongside modification; creation flow details not fully explored