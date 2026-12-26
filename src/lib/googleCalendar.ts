/**
 * Google Calendar API v3 client helper (Spark free plan compatible).
 *
 * Security & privacy design:
 * - Narrowest suitable OAuth scope: `calendar.events.owned`
 *   (read/create/update/delete events on calendars the user owns only).
 * - OAuth access tokens are cached STRICTLY in memory — NEVER in localStorage,
 *   sessionStorage, or Firestore.
 * - Cleared automatically on sign-out (`onAuthStateChanged`) and on Disconnect.
 * - Because Spark free plan has no server-side backend holding refresh tokens,
 *   once the browser session reloads or the short-lived access token expires,
 *   Google requires a quick popup re-authorization (we never fake silent refresh).
 */

import {
  authorizeGoogleWorkspace,
  clearGoogleWorkspaceToken,
  getGoogleWorkspaceToken,
  GOOGLE_CALENDAR_SCOPE,
  hasActiveGoogleWorkspaceToken,
} from './googleAuth';

export const GOOGLE_CALENDAR_SCOPES = [GOOGLE_CALENDAR_SCOPE] as const;

export const GOOGLE_CALENDAR_MAX_OVERRIDES = 5;

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export interface CalendarReminderOverride {
  method: 'popup' | 'email';
  minutes: number;
}

export class CalendarIntegrationError extends Error {
  code: 'no_token' | 'needs_reauth' | 'popup_closed' | 'popup_blocked' | 'api_error' | 'not_found';

  constructor(
    message: string,
    code: CalendarIntegrationError['code'],
  ) {
    super(message);
    this.name = 'CalendarIntegrationError';
    this.code = code;
  }
}

export function hasActiveCalendarToken(): boolean {
  return hasActiveGoogleWorkspaceToken();
}

export function clearCalendarToken(): void {
  clearGoogleWorkspaceToken();
}

export function getInMemoryCalendarToken(): string | null {
  return getGoogleWorkspaceToken();
}

/**
 * Requests combined Google Workspace permission (Calendar + Drive `drive.file`)
 * via the shared in-memory token manager.
 */
export async function authorizeGoogleCalendar(options?: {
  forceConsent?: boolean;
}): Promise<string> {
  try {
    return await authorizeGoogleWorkspace(options);
  } catch (err) {
    if (err instanceof Error) {
      throw new CalendarIntegrationError(err.message, 'api_error');
    }
    throw new CalendarIntegrationError('Failed to authorize Google Calendar.', 'api_error');
  }
}

/**
 * Maps selected reminder offsets (in minutes) into Google Calendar's
 * maximum of 5 overrides per event. When more than 5 valid future reminders
 * are selected, sends the 5 closest to the event/exam start time.
 */
export function buildGoogleCalendarOverrides(
  dueAt: Date,
  leadMinutes?: number | number[],
  now: Date = new Date(),
): CalendarReminderOverride[] {
  const diffMinutes = Math.floor((dueAt.getTime() - now.getTime()) / 60_000);
  if (diffMinutes <= 1) return [];

  const leads = Array.isArray(leadMinutes)
    ? leadMinutes
    : typeof leadMinutes === 'number'
      ? [leadMinutes]
      : [30];

  // Deduplicate, keep strictly before event start and strictly in the future,
  // and sort ascending so slicing keeps the 5 nearest reminders.
  const validMinutes = Array.from(
    new Set(leads.filter((m) => typeof m === 'number' && Number.isFinite(m) && m > 0)),
  )
    .filter((m) => m < diffMinutes)
    .sort((a, b) => a - b);

  // If no selected offset is still in the future, set one prompt alert before start (min 1m)
  if (validMinutes.length === 0 && diffMinutes >= 2) {
    return [{ method: 'popup', minutes: Math.max(1, Math.min(30, diffMinutes - 1)) }];
  }

  return validMinutes
    .slice(0, GOOGLE_CALENDAR_MAX_OVERRIDES)
    .map((minutes) => ({ method: 'popup' as const, minutes }));
}

export interface CalendarEventPayloadParams {
  title: string;
  description?: string;
  location?: string;
  startAt: Date;
  endAt: Date;
  allDay?: boolean;
  timezone: string;
  enableReminders?: boolean;
  leadMinutes?: number | number[];
}

function buildGoogleEventBody(params: CalendarEventPayloadParams) {
  const {
    title,
    description = '',
    location = '',
    startAt,
    endAt,
    allDay = false,
    timezone,
    enableReminders = true,
    leadMinutes,
  } = params;

  const safeEnd = endAt.getTime() > startAt.getTime()
    ? endAt
    : new Date(startAt.getTime() + 30 * 60 * 1000);

  const overrides = enableReminders ? buildGoogleCalendarOverrides(startAt, leadMinutes) : [];

  const startField = allDay
    ? { date: startAt.toISOString().slice(0, 10), timeZone: timezone }
    : { dateTime: startAt.toISOString(), timeZone: timezone };

  const endField = allDay
    ? {
        date: new Date(safeEnd.getTime() + (safeEnd.getTime() === startAt.getTime() ? 86400_000 : 0))
          .toISOString()
          .slice(0, 10),
        timeZone: timezone,
      }
    : { dateTime: safeEnd.toISOString(), timeZone: timezone };

  return {
    summary: title.slice(0, 200),
    description: `${description ? `${description}\n\n` : ''}Synced from Shomoymoto (সময়মতো)`,
    ...(location ? { location: location.slice(0, 200) } : {}),
    start: startField,
    end: endField,
    reminders: {
      useDefault: false,
      overrides,
    },
  };
}

async function calendarFetch(url: string, init: RequestInit): Promise<Response> {
  const token = getInMemoryCalendarToken();
  if (!token) {
    throw new CalendarIntegrationError(
      'Google Calendar session expired. Re-authorize once to continue syncing.',
      'needs_reauth',
    );
  }
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 401 || res.status === 403) {
    clearCalendarToken();
    throw new CalendarIntegrationError(
      'Google Calendar permission expired or was revoked. Please reconnect in Settings or try again.',
      'needs_reauth',
    );
  }
  if (res.status === 404 || res.status === 410) {
    throw new CalendarIntegrationError(
      'The linked Google Calendar event no longer exists.',
      'not_found',
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new CalendarIntegrationError(
      errText || `Google Calendar API error (${res.status}).`,
      'api_error',
    );
  }
  return res;
}

export async function createGoogleCalendarEvent(
  params: CalendarEventPayloadParams,
): Promise<string> {
  const res = await calendarFetch(CALENDAR_API_BASE, {
    method: 'POST',
    body: JSON.stringify(buildGoogleEventBody(params)),
  });
  const data = (await res.json()) as { id?: string };
  if (!data.id) {
    throw new CalendarIntegrationError('Google Calendar did not return an event ID.', 'api_error');
  }
  return data.id;
}

export async function updateGoogleCalendarEvent(
  eventId: string,
  params: CalendarEventPayloadParams,
): Promise<void> {
  await calendarFetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: JSON.stringify(buildGoogleEventBody(params)),
  });
}

export async function markGoogleCalendarEventCompleted(
  eventId: string,
  title: string,
): Promise<void> {
  await calendarFetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      summary: title.startsWith('[Done] ') ? title : `[Done] ${title}`.slice(0, 200),
      reminders: {
        useDefault: false,
        overrides: [],
      },
    }),
  });
}

export async function deleteGoogleCalendarEvent(eventId: string): Promise<void> {
  await calendarFetch(`${CALENDAR_API_BASE}/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}
