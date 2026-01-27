import { format, parse, addDays, setHours, setMinutes, startOfDay, isBefore, addHours } from 'date-fns';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import { env } from '../../config/environment.js';

const TIMEZONE = env.DEFAULT_TIMEZONE;

// Business hours: 07:01 to 22:59
const BUSINESS_START_HOUR = 7;
const BUSINESS_START_MINUTE = 1;
const BUSINESS_END_HOUR = 22;
const BUSINESS_END_MINUTE = 59;

/**
 * Get current date/time in the configured timezone
 */
export function getNow(): Date {
  return toZonedTime(new Date(), TIMEZONE);
}

/**
 * Format date for display in Portuguese
 */
export function formatDateBR(date: Date): string {
  return format(date, 'dd/MM/yyyy');
}

/**
 * Format time for display
 */
export function formatTimeBR(date: Date): string {
  return format(date, 'HH:mm');
}

/**
 * Format full datetime for display
 */
export function formatDateTimeBR(date: Date): string {
  return format(date, "dd/MM/yyyy 'às' HH:mm");
}

/**
 * Parse date string in BR format (dd/MM/yyyy)
 */
export function parseDateBR(dateStr: string): Date | null {
  try {
    return parse(dateStr, 'dd/MM/yyyy', new Date());
  } catch {
    return null;
  }
}

/**
 * Parse time string (HH:mm)
 */
export function parseTime(timeStr: string): { hours: number; minutes: number } | null {
  const match = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return { hours, minutes };
}

/**
 * Check if a time is within business hours
 */
export function isWithinBusinessHours(hours: number, minutes: number): boolean {
  const timeInMinutes = hours * 60 + minutes;
  const startInMinutes = BUSINESS_START_HOUR * 60 + BUSINESS_START_MINUTE;
  const endInMinutes = BUSINESS_END_HOUR * 60 + BUSINESS_END_MINUTE;

  return timeInMinutes >= startInMinutes && timeInMinutes <= endInMinutes;
}

/**
 * Get available time slots for a given date
 * Returns slots that are within business hours and not in the past
 */
export function getAvailableSlots(date: Date): string[] {
  const now = getNow();
  const slots: string[] = [];

  for (let hour = BUSINESS_START_HOUR; hour <= BUSINESS_END_HOUR; hour++) {
    const slotTime = setMinutes(setHours(startOfDay(date), hour), 0);

    // Skip if in the past (with 30 min buffer)
    if (isBefore(slotTime, addHours(now, 0.5))) {
      continue;
    }

    // Skip the last hour since meetings are 1 hour long
    if (hour > BUSINESS_END_HOUR - 1) {
      continue;
    }

    slots.push(format(slotTime, 'HH:mm'));
  }

  return slots;
}

/**
 * Create a Date object from date and time strings
 */
export function createDateTime(dateStr: string, timeStr: string): Date | null {
  const parsedDate = parseDateBR(dateStr);
  const parsedTime = parseTime(timeStr);

  if (!parsedDate || !parsedTime) return null;

  const localDateTime = setMinutes(
    setHours(parsedDate, parsedTime.hours),
    parsedTime.minutes
  );

  return fromZonedTime(localDateTime, TIMEZONE);
}

/**
 * Get the next N business days
 */
export function getNextBusinessDays(count: number): Date[] {
  const days: Date[] = [];
  let currentDate = getNow();

  while (days.length < count) {
    const dayOfWeek = currentDate.getDay();
    // Skip weekends (0 = Sunday, 6 = Saturday)
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      days.push(startOfDay(currentDate));
    }
    currentDate = addDays(currentDate, 1);
  }

  return days;
}

/**
 * Format relative date (hoje, amanha, etc.)
 */
export function formatRelativeDate(date: Date): string {
  const now = getNow();
  const today = startOfDay(now);
  const targetDay = startOfDay(date);

  const diffDays = Math.round((targetDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'hoje';
  if (diffDays === 1) return 'amanha';
  if (diffDays === 2) return 'depois de amanha';

  const weekdays = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  if (diffDays > 0 && diffDays <= 7) {
    return weekdays[date.getDay()];
  }

  return formatDateBR(date);
}
