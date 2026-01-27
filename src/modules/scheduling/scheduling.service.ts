import { format, addHours, parse, setHours, setMinutes, startOfDay } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';
import {
  SchedulingRepository,
  Meeting,
  getSchedulingRepository,
} from './scheduling.repository.js';
import { env } from '../../config/environment.js';
import { createLogger } from '../../shared/utils/logger.js';
import {
  getNow,
  isWithinBusinessHours,
  parseDateBR,
  parseTime,
  getAvailableSlots,
  formatDateBR,
  formatTimeBR,
  formatRelativeDate,
} from '../../shared/utils/date-utils.js';

const logger = createLogger('scheduling-service');

const TIMEZONE = env.DEFAULT_TIMEZONE;

export interface ScheduleResult {
  success: boolean;
  meeting?: Meeting;
  error?: string;
  suggestedSlots?: string[];
}

export interface AvailabilityResult {
  available: boolean;
  slots: string[];
  bookedSlots: string[];
}

export class SchedulingService {
  private repository: SchedulingRepository;

  constructor(repository?: SchedulingRepository) {
    this.repository = repository || getSchedulingRepository();
  }

  /**
   * Schedule a new meeting
   */
  async scheduleMeeting(
    leadId: string,
    dateStr: string,
    timeStr: string,
    title?: string
  ): Promise<ScheduleResult> {
    logger.info('Attempting to schedule meeting', { leadId, dateStr, timeStr });

    // Parse and validate date
    const parsedDate = parseDateBR(dateStr);
    if (!parsedDate) {
      return {
        success: false,
        error: `Data invalida: ${dateStr}. Use o formato DD/MM/YYYY.`,
      };
    }

    // Parse and validate time
    const parsedTime = parseTime(timeStr);
    if (!parsedTime) {
      return {
        success: false,
        error: `Horario invalido: ${timeStr}. Use o formato HH:MM.`,
      };
    }

    // Check business hours
    if (!isWithinBusinessHours(parsedTime.hours, parsedTime.minutes)) {
      return {
        success: false,
        error: 'Horario fora do expediente. Nosso horario e das 07:01 as 22:59.',
        suggestedSlots: await this.getAvailableSlotsForDate(dateStr),
      };
    }

    // Check if in the past
    const now = getNow();
    const meetingDateTime = setMinutes(
      setHours(startOfDay(parsedDate), parsedTime.hours),
      parsedTime.minutes
    );

    if (meetingDateTime < now) {
      return {
        success: false,
        error: 'Nao e possivel agendar para um horario que ja passou.',
        suggestedSlots: await this.getAvailableSlotsForDate(dateStr),
      };
    }

    // Format for database
    const scheduledDate = format(parsedDate, 'yyyy-MM-dd');
    const startTime = `${String(parsedTime.hours).padStart(2, '0')}:${String(parsedTime.minutes).padStart(2, '0')}:00`;
    const endTime = format(addHours(meetingDateTime, 1), 'HH:mm:ss');

    // Check for conflicts
    const conflict = await this.repository.checkConflict(scheduledDate, startTime);
    if (conflict) {
      logger.info('Meeting conflict detected', { scheduledDate, startTime });
      const availableSlots = await this.getAvailableSlotsForDate(dateStr);
      return {
        success: false,
        error: `Ja existe uma reuniao agendada para ${formatTimeBR(meetingDateTime)}. `,
        suggestedSlots: availableSlots,
      };
    }

    // Create timestamps with timezone
    const startsAt = fromZonedTime(meetingDateTime, TIMEZONE);
    const endsAt = fromZonedTime(addHours(meetingDateTime, 1), TIMEZONE);

    // Create the meeting
    try {
      const meeting = await this.repository.create({
        lead_id: leadId,
        title: title || 'Reuniao VistraIA',
        scheduled_date: scheduledDate,
        start_time: startTime,
        end_time: endTime,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
      });

      logger.info('Meeting scheduled successfully', {
        meetingId: meeting.id,
        leadId,
        date: scheduledDate,
        time: startTime,
      });

      return {
        success: true,
        meeting,
      };
    } catch (error) {
      logger.error('Error scheduling meeting', { error });
      return {
        success: false,
        error: 'Erro ao criar agendamento. Tente novamente.',
      };
    }
  }

  /**
   * Get available slots for a specific date
   */
  async getAvailableSlotsForDate(dateStr: string): Promise<string[]> {
    const parsedDate = parseDateBR(dateStr);
    if (!parsedDate) {
      return [];
    }

    const scheduledDate = format(parsedDate, 'yyyy-MM-dd');

    // Get all possible slots
    const allSlots = getAvailableSlots(parsedDate);

    // Get booked meetings for this date
    const bookedMeetings = await this.repository.getMeetingsForDate(scheduledDate);
    const bookedTimes = new Set(
      bookedMeetings.map((m) => m.start_time.substring(0, 5))
    );

    // Filter out booked slots
    return allSlots.filter((slot) => !bookedTimes.has(slot));
  }

  /**
   * Get availability info for a date
   */
  async getAvailability(dateStr: string): Promise<AvailabilityResult> {
    const parsedDate = parseDateBR(dateStr);
    if (!parsedDate) {
      return { available: false, slots: [], bookedSlots: [] };
    }

    const scheduledDate = format(parsedDate, 'yyyy-MM-dd');
    const allSlots = getAvailableSlots(parsedDate);

    const bookedMeetings = await this.repository.getMeetingsForDate(scheduledDate);
    const bookedSlots = bookedMeetings.map((m) => m.start_time.substring(0, 5));
    const bookedSet = new Set(bookedSlots);

    const availableSlots = allSlots.filter((slot) => !bookedSet.has(slot));

    return {
      available: availableSlots.length > 0,
      slots: availableSlots,
      bookedSlots,
    };
  }

  /**
   * Get meetings for a lead
   */
  async getLeadMeetings(leadId: string): Promise<Meeting[]> {
    return this.repository.findByLeadId(leadId);
  }

  /**
   * Get upcoming meetings for a lead
   */
  async getUpcomingMeetings(leadId: string): Promise<Meeting[]> {
    const meetings = await this.repository.findByLeadId(leadId);
    const now = new Date();

    return meetings.filter(
      (m) => new Date(m.starts_at) > now && m.status === 'scheduled'
    );
  }

  /**
   * Cancel a meeting
   */
  async cancelMeeting(meetingId: string): Promise<Meeting> {
    return this.repository.cancel(meetingId);
  }

  /**
   * Format meeting details for display
   */
  formatMeetingDetails(meeting: Meeting): string {
    const date = parse(meeting.scheduled_date, 'yyyy-MM-dd', new Date());
    const time = meeting.start_time.substring(0, 5);

    const relativeDate = formatRelativeDate(date);
    const formattedDate = formatDateBR(date);

    if (relativeDate === formattedDate) {
      return `${formattedDate} as ${time}`;
    }

    return `${relativeDate} (${formattedDate}) as ${time}`;
  }
}

// Singleton instance
let serviceInstance: SchedulingService | null = null;

export function getSchedulingService(): SchedulingService {
  if (!serviceInstance) {
    serviceInstance = new SchedulingService();
  }
  return serviceInstance;
}
