# Feature Specification: Personal Project TodoList & Smart Reminders

**Feature ID**: `001-personal-todolist`
**Status**: Approved

## User Scenarios & Testing

### US-1: Cross-Device Access via GitHub Link
- **Given** the app is deployed to GitHub Pages
- **When** the user opens the GitHub Pages URL on any computer or browser and signs in with their personal account
- **Then** all projects, tasks, deadlines, and completion progress load from cloud persistence (Supabase).

### US-2: Project Management & Completion Progress
- **Given** an authenticated user
- **When** the user creates a project (name, color, optional description) or deletes an existing project
- **Then** the project list updates immediately, deleting a project cascades to its tasks after confirmation, and each project displays its completion percentage (`completedTasks / totalTasks * 100`, `0%` when empty) along with counts (`done/total`).

### US-3: Task Management with Deadlines
- **Given** a selected project
- **When** the user adds a task with title, optional notes, and deadline date/time (`deadline`), toggles completion, edits, or deletes the task
- **Then** the task persists in Supabase, the project's completion percentage recalculates immediately, and deadline status badges reflect overdue/upcoming state.

### US-4: Automated Email Reminders (24h & 5h Before Deadline)
- **Given** an incomplete task with a `deadline` and notification email configured
- **When** the remaining time enters `(5h, 24h]` before deadline
- **Then** the scheduled reminder worker sends a **24-hour reminder email** and records `reminded_24h_at` so it is never duplicated.
- **When** the remaining time enters `(0h, 5h]` before deadline
- **Then** the scheduled reminder worker sends a **5-hour reminder email** and records `reminded_5h_at` (and prevents sending a stale 24h email if the task was created less than 5 hours before deadline).

### US-5: Google Calendar Deadline Sync
- **Given** the user connects Google Calendar via OAuth 2.0
- **When** the user creates or updates a task with a deadline and Calendar Sync enabled (or clicks Sync)
- **Then** an event is created or updated on the user's primary Google Calendar with title, project context, and deadline timestamp, and `google_event_id` is saved on the task.
- **When** the user deletes a synced task while connected
- **Then** the corresponding Google Calendar event is removed (or gracefully ignored if already deleted).

## Functional Requirements
- `FR-001`: Static SPA build compatible with GitHub Pages subpath (`VITE_BASE_PATH` / relative `./` asset resolution) and hash/path-safe routing.
- `FR-002`: User authentication (Email/Password sign-up/sign-in) via Supabase Auth so personal data is isolated per user across devices.
- `FR-003`: CRUD for Projects (`create`, `read`, `update`, `delete` with cascade confirmation).
- `FR-004`: CRUD for Tasks within Projects (`title`, `notes`, `deadline`, `is_completed`, `priority`, `google_event_id`).
- `FR-005`: Real-time project completion percentage calculation (`Math.round((completed / total) * 100)` or `0` when `total === 0`) and overall dashboard summary.
- `FR-006`: Google Identity Services OAuth 2.0 + Google Calendar API v3 (`POST/PATCH/DELETE` events) + fallback quick-add URL when OAuth is disconnected.
- `FR-007`: Background GitHub Actions cron workflow (`*/15 * * * *`) executing `scripts/send-reminders.mjs` to dispatch 24h and 5h email notifications via Resend or Gmail SMTP (`nodemailer`).
- `FR-008`: Task reminder status visibility in UI (`reminded_24h_at`, `reminded_5h_at`) and configurable notification email + timezone in user settings.

## Edge Cases
- Project with 0 tasks must report `0%` completion (no `NaN`).
- Task created 3 hours before deadline: only the 5h reminder should be sent; 24h reminder is skipped/marked suppressed so the user does not receive two emails at once.
- Task deadline edited to a later future date: `reminded_24h_at` and `reminded_5h_at` reset to `null` so new reminders trigger appropriately.
- Task marked completed before 24h or 5h mark: no reminder emails are sent.
- Google OAuth access token expires after 1 hour: UI detects `401`, prompts seamless re-authorization, and does not lose task data in Supabase.

## Success Criteria
- All unit tests for progress calculation, reminder windows, and date helpers pass via `npm test`.
- `npx tsc --noEmit` and `npm run build` succeed with zero errors.
- GitHub Actions deployment workflow and email reminder workflow validate cleanly.
