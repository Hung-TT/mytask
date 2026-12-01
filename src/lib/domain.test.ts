import { describe, expect, it } from 'vitest';
import {
  buildGoogleCalendarQuickAddUrl,
  calculateProjectProgress,
  determineReminderAction,
  fromDateTimeLocalValue,
  getDeadlineBadge,
  shouldResetRemindersOnDeadlineChange,
  toDateTimeLocalValue,
} from './domain';
import { buildCalendarEventPayload } from './googleCalendar';
import { normalizeSupabaseUrl } from './config';

describe('calculateProjectProgress', () => {
  it('returns 0% for empty project', () => {
    expect(calculateProjectProgress([])).toEqual({
      total: 0,
      completed: 0,
      remaining: 0,
      percentage: 0,
    });
  });

  it('rounds completion percentage accurately', () => {
    const tasks = [
      { is_completed: true },
      { is_completed: false },
      { is_completed: true },
    ];
    expect(calculateProjectProgress(tasks)).toEqual({
      total: 3,
      completed: 2,
      remaining: 1,
      percentage: 67,
    });
  });

  it('returns 100% when all tasks are completed', () => {
    expect(
      calculateProjectProgress([{ is_completed: true }, { is_completed: true }])
    ).toEqual({
      total: 2,
      completed: 2,
      remaining: 0,
      percentage: 100,
    });
  });
});

describe('determineReminderAction', () => {
  const now = new Date('2026-12-01T10:00:00.000Z');

  it('returns send_24h when deadline is 20 hours away and not yet reminded', () => {
    const deadline = new Date(now.getTime() + 20 * 60 * 60 * 1000).toISOString();
    expect(
      determineReminderAction(
        { is_completed: false, deadline, reminded_24h_at: null, reminded_5h_at: null },
        now
      )
    ).toBe('send_24h');
  });

  it('returns none when 24h reminder already sent and still > 5h left', () => {
    const deadline = new Date(now.getTime() + 10 * 60 * 60 * 1000).toISOString();
    expect(
      determineReminderAction(
        {
          is_completed: false,
          deadline,
          reminded_24h_at: '2026-12-01T06:00:00.000Z',
          reminded_5h_at: null,
        },
        now
      )
    ).toBe('none');
  });

  it('returns send_5h when deadline is 4.5 hours away', () => {
    const deadline = new Date(now.getTime() + 4.5 * 60 * 60 * 1000).toISOString();
    expect(
      determineReminderAction(
        {
          is_completed: false,
          deadline,
          reminded_24h_at: '2026-11-30T15:00:00.000Z',
          reminded_5h_at: null,
        },
        now
      )
    ).toBe('send_5h');
  });

  it('skips 24h reminder and sends 5h reminder if task deadline is <= 5h away', () => {
    const deadline = new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString();
    expect(
      determineReminderAction(
        { is_completed: false, deadline, reminded_24h_at: null, reminded_5h_at: null },
        now
      )
    ).toBe('send_5h');
  });

  it('returns none for completed or overdue tasks', () => {
    const past = new Date(now.getTime() - 60 * 1000).toISOString();
    const future = new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString();
    expect(
      determineReminderAction(
        { is_completed: true, deadline: future, reminded_24h_at: null, reminded_5h_at: null },
        now
      )
    ).toBe('none');
    expect(
      determineReminderAction(
        { is_completed: false, deadline: past, reminded_24h_at: null, reminded_5h_at: null },
        now
      )
    ).toBe('none');
  });
});

describe('deadline helpers and calendar payload', () => {
  it('detects deadline changes accurately', () => {
    expect(shouldResetRemindersOnDeadlineChange(null, null)).toBe(false);
    expect(
      shouldResetRemindersOnDeadlineChange(
        '2026-12-02T10:00:00.000Z',
        '2026-12-02T10:00:00.000Z'
      )
    ).toBe(false);
    expect(
      shouldResetRemindersOnDeadlineChange(
        '2026-12-02T10:00:00.000Z',
        '2026-12-03T10:00:00.000Z'
      )
    ).toBe(true);
  });

  it('roundtrips datetime-local values', () => {
    const iso = fromDateTimeLocalValue('2026-12-10T14:30');
    expect(iso).not.toBeNull();
    expect(toDateTimeLocalValue(iso)).toBe('2026-12-10T14:30');
  });

  it('computes deadline urgency badges', () => {
    const now = new Date('2026-12-01T10:00:00.000Z');
    expect(getDeadlineBadge(null, false, now).tone).toBe('neutral');
    expect(
      getDeadlineBadge(new Date(now.getTime() + 2 * 3600_000).toISOString(), false, now).tone
    ).toBe('urgent');
    expect(
      getDeadlineBadge(new Date(now.getTime() + 12 * 3600_000).toISOString(), false, now).tone
    ).toBe('soon');
    expect(
      getDeadlineBadge(new Date(now.getTime() - 1000).toISOString(), false, now).tone
    ).toBe('overdue');
    expect(
      getDeadlineBadge(new Date(now.getTime() - 1000).toISOString(), true, now).tone
    ).toBe('done');
  });

  it('builds Google Calendar quick-add URL and API event payload', () => {
    const deadlineIso = '2026-12-05T10:00:00.000Z';
    const url = buildGoogleCalendarQuickAddUrl({
      title: 'Nộp bài',
      projectName: 'Đồ án',
      deadlineIso,
    });
    expect(url).toContain('https://calendar.google.com/calendar/render?');
    expect(url).toContain('20261205T093000Z%2F20261205T100000Z');

    const payload = buildCalendarEventPayload({
      title: 'Nộp bài',
      projectName: 'Đồ án',
      deadlineIso,
      timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(payload.summary).toBe('[Deadline] Nộp bài');
    expect(payload.start.dateTime).toBe('2026-12-05T09:30:00.000Z');
    expect(payload.end.dateTime).toBe('2026-12-05T10:00:00.000Z');
    expect(payload.reminders.overrides).toEqual([
      { method: 'popup', minutes: 1440 },
      { method: 'popup', minutes: 300 },
    ]);
  });

  it('normalizes Supabase Data API URLs by stripping /rest/v1/', () => {
    expect(normalizeSupabaseUrl('https://abc.supabase.co/rest/v1/')).toBe('https://abc.supabase.co');
    expect(normalizeSupabaseUrl('https://abc.supabase.co/')).toBe('https://abc.supabase.co');
  });
});
