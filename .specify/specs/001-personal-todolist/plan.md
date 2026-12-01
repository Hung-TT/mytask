# Implementation Plan: Personal Project TodoList & Smart Reminders

**Feature ID**: `001-personal-todolist`

## Architecture Overview
1. **Frontend (GitHub Pages SPA)**:
   - React 18 + TypeScript + Vite + Tailwind CSS + Lucide icons.
   - Base path configured via `base: './'` in `vite.config.ts` so the bundle works under any GitHub Pages repository URL (`https://<user>.github.io/<repo>/`) as well as `localhost`.
   - Supports build-time `VITE_*` configuration (injected by GitHub Actions Variables) plus an optional in-app Runtime Config modal (stored in `localStorage`) for testing/custom Supabase/Google Client IDs.
2. **Database & Auth (Supabase)**:
   - `supabase/schema.sql` defines `user_settings`, `projects`, and `tasks` with RLS policies (`auth.uid() = user_id`), indexes on `(is_completed, deadline)` for fast reminder queries, and `updated_at` triggers.
3. **Google Calendar Integration (`src/lib/googleCalendar.ts`)**:
   - Loads Google Identity Services (`https://accounts.google.com/gsi/client`) dynamically when Client ID is configured.
   - Requests `https://www.googleapis.com/auth/calendar.events` token client-side.
   - Maps task deadlines to 30-minute (or point-in-time) Google Calendar events with reminder popups, saving `google_event_id` and `google_event_link` back to Supabase.
4. **Scheduled Email Reminders (`.github/workflows/email-reminders.yml` + `scripts/send-reminders.mjs`)**:
   - Runs every 15 minutes via GitHub Actions cron (`*/15 * * * *`) and supports manual `workflow_dispatch`.
   - Uses `@supabase/supabase-js` with `SUPABASE_SERVICE_ROLE_KEY` to inspect incomplete tasks with deadlines in the next 24h.
   - Evaluates reminder eligibility via shared pure rules (`determineReminderStage`) and updates `reminded_24h_at` / `reminded_5h_at` atomically after sending.
   - Dispatches emails via Resend REST API (`RESEND_API_KEY`) or Gmail/SMTP (`nodemailer` with `SMTP_USER`, `SMTP_PASS`).

## Data Model
- `user_settings`: `user_id (PK)`, `notify_email`, `timezone` (default `'Asia/Ho_Chi_Minh'`), `updated_at`.
- `projects`: `id (UUID PK)`, `user_id (FK)`, `name`, `description`, `color`, `created_at`, `updated_at`.
- `tasks`: `id (UUID PK)`, `user_id (FK)`, `project_id (FK ON DELETE CASCADE)`, `title`, `notes`, `priority`, `deadline (TIMESTAMPTZ)`, `is_completed (BOOLEAN)`, `completed_at`, `google_event_id`, `google_event_link`, `reminded_24h_at`, `reminded_5h_at`, `created_at`, `updated_at`.

## Security & Deployment
- GitHub Actions Deploy workflow (`.github/workflows/deploy.yml`) builds `dist/` using repository variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_GOOGLE_CLIENT_ID`) and deploys to GitHub Pages.
- GitHub Actions Email Cron workflow reads `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `RESEND_API_KEY` or `SMTP_*` from GitHub Encrypted Secrets.

## Verification Strategy
- `src/lib/domain.test.ts`: Vitest unit tests covering:
  - `calculateProjectProgress` (empty, partial, 100%, rounding)
  - `determineReminderAction` (24h window, 5h window, already reminded, completed task, overdue task, created < 5h before deadline)
  - `shouldResetRemindersOnDeadlineChange`
  - `buildGoogleCalendarQuickAddUrl` and event payload builder
- `npx tsc --noEmit`
- `npm test`
- `npm run build`
