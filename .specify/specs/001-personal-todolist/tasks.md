# Task Breakdown: Personal Project TodoList & Smart Reminders

- [x] **T001**: Initialize Spec-Kit constitution, templates, spec, plan, and task breakdown.
- [x] **T002**: Scaffold Vite + React + TypeScript + Tailwind CSS + Vitest project and install dependencies (`npm install`).
- [x] **T003**: Create `supabase/schema.sql` with `user_settings`, `projects`, `tasks`, RLS policies, and indexes.
- [x] **T004**: Implement pure domain helpers (`src/lib/domain.ts`) for project progress %, reminder window logic (24h & 5h), and deadline formatting.
- [x] **T005**: Implement Supabase client, auth flow, settings persistence, and CRUD services for projects & tasks.
- [x] **T006**: Implement Google Calendar OAuth 2.0 + REST API sync (`src/lib/googleCalendar.ts`) and quick-add fallback.
- [x] **T007**: Build responsive UI (Auth screen, Project sidebar with % progress bars, Task workspace with deadline picker, Calendar sync badges, Email reminder status, Settings & Setup guide modal).
- [x] **T008**: Implement GitHub Actions workflows (`.github/workflows/deploy.yml`, `.github/workflows/email-reminders.yml`) and Node reminder worker (`scripts/send-reminders.mjs`).
- [x] **T009**: Write unit tests (`src/lib/domain.test.ts`) and verify `tsc --noEmit`, `npm test`, and `npm run build`.
- [x] **T010**: Write comprehensive `README.md` setup guide (Supabase, Google OAuth, GitHub Secrets, GitHub Pages).
