/**
 * Validation constants & helpers synchronized verbatim with firebase-blueprint.json
 * and firestore.rules.
 */

export const FIELD_LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 100,
  PHOTO_URL_MAX: 500,
  TIMEZONE_MAX: 64,
  EMAIL_MAX: 200,
  PHONE_MAX: 32,
  DOB_MAX: 10,
  BIO_MAX: 500,
  TASK_TITLE_MAX: 160,
  TASK_DESC_MAX: 2000,
  CATEGORY_MAX: 60,
  EVENT_TITLE_MAX: 160,
  EVENT_DESC_MAX: 2000,
  EVENT_LOCATION_MAX: 200,
  SUMMARY_MAX: 180,
  CIRCULAR_TITLE_MAX: 200,
  CIRCULAR_ORG_MAX: 160,
  CIRCULAR_CATEGORY_MAX: 80,
  CIRCULAR_LOCATION_MAX: 120,
  CIRCULAR_SUMMARY_MAX: 2000,
  CIRCULAR_SOURCE_NAME_MAX: 120,
  CIRCULAR_SOURCE_URL_MAX: 500,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const TIME_HHMM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length >= 3 && trimmed.length <= FIELD_LIMITS.EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isValidHttpsUrl(url: string, allowEmpty = true): boolean {
  const trimmed = url.trim();
  if (!trimmed) return allowEmpty;
  if (trimmed.length > FIELD_LIMITS.PHOTO_URL_MAX) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password should include at least one letter and one number.';
  }
  return null;
}

export function validateTaskInput(input: {
  title: string;
  description: string;
  category: string;
  dueAt: string;
}): string | null {
  const title = input.title.trim();
  if (!title) return 'Task title is required.';
  if (title.length > FIELD_LIMITS.TASK_TITLE_MAX) {
    return `Title must be ${FIELD_LIMITS.TASK_TITLE_MAX} characters or fewer.`;
  }
  if (input.description.trim().length > FIELD_LIMITS.TASK_DESC_MAX) {
    return `Description must be ${FIELD_LIMITS.TASK_DESC_MAX} characters or fewer.`;
  }
  if (input.category.trim().length > FIELD_LIMITS.CATEGORY_MAX) {
    return `Category must be ${FIELD_LIMITS.CATEGORY_MAX} characters or fewer.`;
  }
  if (!input.dueAt) return 'A due date and time is required.';
  const due = new Date(input.dueAt);
  if (Number.isNaN(due.getTime())) return 'Due date is invalid.';
  return null;
}

export function validateEventInput(input: {
  title: string;
  description: string;
  location: string;
  category: string;
  startAt: string;
  endAt: string;
}): string | null {
  const title = input.title.trim();
  if (!title) return 'Event title is required.';
  if (title.length > FIELD_LIMITS.EVENT_TITLE_MAX) {
    return `Title must be ${FIELD_LIMITS.EVENT_TITLE_MAX} characters or fewer.`;
  }
  if (input.description.trim().length > FIELD_LIMITS.EVENT_DESC_MAX) {
    return `Description must be ${FIELD_LIMITS.EVENT_DESC_MAX} characters or fewer.`;
  }
  if (input.location.trim().length > FIELD_LIMITS.EVENT_LOCATION_MAX) {
    return `Location must be ${FIELD_LIMITS.EVENT_LOCATION_MAX} characters or fewer.`;
  }
  if (!input.category.trim()) return 'Category is required.';
  const start = new Date(input.startAt);
  const end = new Date(input.endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Start and end dates must be valid.';
  }
  if (end.getTime() < start.getTime()) {
    return 'End time cannot be earlier than start time.';
  }
  return null;
}
