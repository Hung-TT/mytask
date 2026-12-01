# MyTask Constitution

## 1. Purpose & Core Principles
- **Anywhere Access**: The application must run cleanly as a static web app on GitHub Pages so opening the GitHub Pages URL from any machine immediately provides full functionality after login.
- **Zero-Cost Serverless Architecture**: Rely solely on free-tier managed services (GitHub Pages, GitHub Actions, Supabase Free Tier, Google Calendar API, Gmail SMTP or Resend Free Tier) with no credit card or always-on VM required.
- **Spec-Driven Development**: Every feature starts from `.specify/specs/<feature>/spec.md`, translates into `plan.md`, breaks down into `tasks.md`, and is verified with automated tests before completion.

## 2. Technology Standards
- **Frontend**: React 18+, TypeScript (strict mode), Vite (configured for GitHub Pages base path), Tailwind CSS.
- **Backend / Persistence**: Supabase (PostgreSQL with Row-Level Security enabled on all user tables + Supabase Auth).
- **Calendar Integration**: Google Identity Services (OAuth 2.0 client-side token flow) + Google Calendar REST API v3 (`calendar.events` scope).
- **Scheduled Notifications**: GitHub Actions scheduled workflow running a Node.js script (`scripts/send-reminders.mjs`) using `SUPABASE_SERVICE_ROLE_KEY` and either Resend or Gmail SMTP (`nodemailer`).
- **Testing**: Vitest for pure domain logic (completion percentage, reminder time-window calculation, deadline formatting).

## 3. Security & Privacy Guardrails
- Never expose `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_PASS`, or `RESEND_API_KEY` in frontend code or `VITE_*` variables.
- Enforce PostgreSQL Row-Level Security (`auth.uid() = user_id`) on `projects`, `tasks`, and `user_settings`.
- Google Calendar OAuth tokens remain only in browser memory/session, never persisted in the database.
- All destructive actions (deleting a project or task) require explicit UI confirmation or clear undo/warning when cascading tasks.

## 4. UX & Code Quality Standards
- Pure business logic (progress calculation, reminder eligibility, date helpers) must be isolated in `src/lib/` with unit tests.
- UI must remain responsive across desktop and mobile viewports, with Vietnamese/English-friendly clean typography and immediate optimistic or clear loading feedback.
