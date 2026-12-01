import { getRuntimeConfig } from './config';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
          }) => TokenClient;
          revoke: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;
let activeAccessToken: string | null = null;
let tokenExpiresAt = 0;

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(getRuntimeConfig().googleClientId);
}

export function isGoogleCalendarConnected(): boolean {
  return Boolean(activeAccessToken && Date.now() < tokenExpiresAt - 30_000);
}

export function disconnectGoogleCalendar(): void {
  const token = activeAccessToken;
  activeAccessToken = null;
  tokenExpiresAt = 0;
  if (token && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token, () => {});
  }
}

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Không thể tải Google Identity Services.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Không thể tải Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function connectGoogleCalendar(interactivePrompt = 'consent'): Promise<string> {
  const clientId = getRuntimeConfig().googleClientId;
  if (!clientId) {
    throw new Error('Chưa cấu hình VITE_GOOGLE_CLIENT_ID.');
  }

  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 chưa sẵn sàng.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Từ chối cấp quyền Google Calendar.'));
          return;
        }
        activeAccessToken = response.access_token;
        const expiresInSec = response.expires_in ?? 3500;
        tokenExpiresAt = Date.now() + expiresInSec * 1000;
        resolve(response.access_token);
      },
    });
    client.requestAccessToken({ prompt: interactivePrompt });
  });
}

async function ensureAccessToken(): Promise<string> {
  if (isGoogleCalendarConnected() && activeAccessToken) {
    return activeAccessToken;
  }
  return connectGoogleCalendar('');
}

export interface CalendarEventInput {
  title: string;
  notes?: string;
  projectName: string;
  deadlineIso: string;
  timezone: string;
  existingEventId?: string | null;
}

export interface CalendarEventResult {
  eventId: string;
  htmlLink: string;
}

export function buildCalendarEventPayload(input: CalendarEventInput) {
  const endDate = new Date(input.deadlineIso);
  const startDate = new Date(endDate.getTime() - 30 * 60 * 1000);

  return {
    summary: `[Deadline] ${input.title}`,
    description: [
      `Dự án: ${input.projectName}`,
      input.notes?.trim() ? `Ghi chú: ${input.notes.trim()}` : '',
      'Đồng bộ tự động từ MyTask.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    start: {
      dateTime: startDate.toISOString(),
      timeZone: input.timezone || 'Asia/Ho_Chi_Minh',
    },
    end: {
      dateTime: endDate.toISOString(),
      timeZone: input.timezone || 'Asia/Ho_Chi_Minh',
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'popup', minutes: 24 * 60 },
        { method: 'popup', minutes: 5 * 60 },
      ],
    },
  };
}

export async function upsertGoogleCalendarEvent(input: CalendarEventInput): Promise<CalendarEventResult> {
  const token = await ensureAccessToken();
  const payload = buildCalendarEventPayload(input);

  const method = input.existingEventId ? 'PATCH' : 'POST';
  const url = input.existingEventId
    ? `${CALENDAR_API_BASE}/${encodeURIComponent(input.existingEventId)}`
    : CALENDAR_API_BASE;

  let response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  // If the previously linked event was manually deleted from Google Calendar, recreate it.
  if (response.status === 404 && input.existingEventId) {
    response = await fetch(CALENDAR_API_BASE, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  }

  if (response.status === 401) {
    activeAccessToken = null;
    tokenExpiresAt = 0;
    throw new Error('Phiên Google Calendar đã hết hạn. Vui lòng kết nối lại Google Calendar.');
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Calendar API lỗi (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { id: string; htmlLink: string };
  return {
    eventId: data.id,
    htmlLink: data.htmlLink,
  };
}

export async function deleteGoogleCalendarEvent(eventId: string): Promise<void> {
  if (!eventId || !isGoogleCalendarConnected() || !activeAccessToken) {
    return;
  }

  const response = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${activeAccessToken}`,
    },
  });

  if (!response.ok && response.status !== 404 && response.status !== 410) {
    throw new Error(`Không thể xoá sự kiện trên Google Calendar (${response.status}).`);
  }
}
