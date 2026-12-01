import type { ProjectProgress, ReminderAction, Task } from '../types';

const HOURS_24_MS = 24 * 60 * 60 * 1000;
const HOURS_5_MS = 5 * 60 * 60 * 1000;

/**
 * Calculates completion percentage and task counts for a project.
 */
export function calculateProjectProgress(tasks: Pick<Task, 'is_completed'>[]): ProjectProgress {
  const total = tasks.length;
  if (total === 0) {
    return { total: 0, completed: 0, remaining: 0, percentage: 0 };
  }
  const completed = tasks.reduce((count, task) => count + (task.is_completed ? 1 : 0), 0);
  const remaining = total - completed;
  const percentage = Math.round((completed / total) * 100);
  return { total, completed, remaining, percentage };
}

/**
 * Determines which email reminder stage should be sent for a task at `now`.
 * - 24h reminder fires when 5h < timeLeft <= 24h and `reminded_24h_at` is unset.
 * - 5h reminder fires when 0 < timeLeft <= 5h and `reminded_5h_at` is unset.
 */
export function determineReminderAction(
  task: Pick<Task, 'is_completed' | 'deadline' | 'reminded_24h_at' | 'reminded_5h_at'>,
  now: Date = new Date()
): ReminderAction {
  if (task.is_completed || !task.deadline) {
    return 'none';
  }

  const deadlineMs = new Date(task.deadline).getTime();
  if (Number.isNaN(deadlineMs)) {
    return 'none';
  }

  const diffMs = deadlineMs - now.getTime();
  if (diffMs <= 0) {
    return 'none';
  }

  if (diffMs <= HOURS_5_MS) {
    return task.reminded_5h_at ? 'none' : 'send_5h';
  }

  if (diffMs <= HOURS_24_MS) {
    return task.reminded_24h_at ? 'none' : 'send_24h';
  }

  return 'none';
}

/**
 * Resets reminder flags if the user updates a task's deadline.
 */
export function shouldResetRemindersOnDeadlineChange(
  previousDeadline: string | null,
  nextDeadline: string | null
): boolean {
  if (!previousDeadline && !nextDeadline) return false;
  if (previousDeadline === nextDeadline) return false;
  if (!previousDeadline || !nextDeadline) return true;
  return new Date(previousDeadline).getTime() !== new Date(nextDeadline).getTime();
}

/**
 * Formats an ISO timestamp for HTML `<input type="datetime-local">`.
 */
export function toDateTimeLocalValue(isoString: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Converts an HTML `<input type="datetime-local">` value to a UTC ISO string.
 */
export function fromDateTimeLocalValue(localValue: string): string | null {
  if (!localValue.trim()) return null;
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Human-readable Vietnamese status label for a task's deadline.
 */
export function getDeadlineBadge(
  deadline: string | null,
  isCompleted: boolean,
  now: Date = new Date()
): { label: string; tone: 'neutral' | 'soon' | 'urgent' | 'overdue' | 'done' } {
  if (!deadline) {
    return { label: 'Không có deadline', tone: 'neutral' };
  }
  if (isCompleted) {
    return { label: 'Đã hoàn thành', tone: 'done' };
  }

  const diffMs = new Date(deadline).getTime() - now.getTime();
  if (diffMs <= 0) {
    return { label: 'Đã quá hạn', tone: 'overdue' };
  }

  const hours = diffMs / (1000 * 60 * 60);
  if (hours <= 5) {
    const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
    return {
      label: mins < 60 ? `Còn ${mins} phút` : `Còn ${Math.ceil(hours)} giờ (gấp)`,
      tone: 'urgent',
    };
  }
  if (hours <= 24) {
    return { label: `Còn ${Math.ceil(hours)} giờ`, tone: 'soon' };
  }
  const days = Math.floor(hours / 24);
  return { label: `Còn ${days} ngày`, tone: 'neutral' };
}

/**
 * Builds a fallback Google Calendar "Create Event" URL for users without OAuth connected.
 */
export function buildGoogleCalendarQuickAddUrl(params: {
  title: string;
  notes?: string;
  projectName?: string;
  deadlineIso: string;
}): string {
  const end = new Date(params.deadlineIso);
  const start = new Date(end.getTime() - 30 * 60 * 1000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const detailsParts = [
    params.projectName ? `Dự án: ${params.projectName}` : '',
    params.notes?.trim() || '',
    'Tạo từ MyTask',
  ].filter(Boolean);

  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: `[Deadline] ${params.title}`,
    dates: `${fmt(start)}/${fmt(end)}`,
    details: detailsParts.join('\n\n'),
  });

  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}
