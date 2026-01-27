import { supabase } from '../../config/supabase.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('scheduling-repository');

export interface Meeting {
  id: string;
  lead_id: string;
  title: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  starts_at: string;
  ends_at: string;
  status: string;
  notes: string | null;
  created_at: string;
}

export interface CreateMeetingData {
  lead_id: string;
  title?: string;
  scheduled_date: string; // YYYY-MM-DD
  start_time: string; // HH:MM:SS
  end_time: string; // HH:MM:SS
  starts_at: string; // ISO timestamp
  ends_at: string; // ISO timestamp
  notes?: string;
}

export class SchedulingRepository {
  /**
   * Create a new meeting
   */
  async create(data: CreateMeetingData): Promise<Meeting> {
    const { data: meeting, error } = await supabase
      .from('meetings')
      .insert({
        lead_id: data.lead_id,
        title: data.title || 'Reuniao VistraIA',
        scheduled_date: data.scheduled_date,
        start_time: data.start_time,
        end_time: data.end_time,
        starts_at: data.starts_at,
        ends_at: data.ends_at,
        notes: data.notes || null,
        status: 'scheduled',
      })
      .select()
      .single();

    if (error) {
      logger.error('Error creating meeting', { data, error });
      throw error;
    }

    logger.info('Created meeting', {
      meetingId: meeting.id,
      leadId: data.lead_id,
      date: data.scheduled_date,
      time: data.start_time,
    });

    return meeting;
  }

  /**
   * Find meetings by lead ID
   */
  async findByLeadId(leadId: string): Promise<Meeting[]> {
    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .eq('lead_id', leadId)
      .order('starts_at', { ascending: true });

    if (error) {
      logger.error('Error finding meetings by lead', { leadId, error });
      throw error;
    }

    return data || [];
  }

  /**
   * Find a specific meeting by ID
   */
  async findById(id: string): Promise<Meeting | null> {
    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') {
      logger.error('Error finding meeting by id', { id, error });
      throw error;
    }

    return data;
  }

  /**
   * Check for conflicts at a specific date/time
   */
  async checkConflict(scheduledDate: string, startTime: string): Promise<Meeting | null> {
    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .eq('scheduled_date', scheduledDate)
      .eq('start_time', startTime)
      .eq('status', 'scheduled')
      .single();

    if (error && error.code !== 'PGRST116') {
      logger.error('Error checking conflict', { scheduledDate, startTime, error });
      throw error;
    }

    return data;
  }

  /**
   * Get all scheduled meetings for a specific date
   */
  async getMeetingsForDate(scheduledDate: string): Promise<Meeting[]> {
    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .eq('scheduled_date', scheduledDate)
      .eq('status', 'scheduled')
      .order('start_time', { ascending: true });

    if (error) {
      logger.error('Error getting meetings for date', { scheduledDate, error });
      throw error;
    }

    return data || [];
  }

  /**
   * Get upcoming meetings (next N days)
   */
  async getUpcoming(days: number = 7): Promise<Meeting[]> {
    const today = new Date().toISOString().split('T')[0];
    const future = new Date();
    future.setDate(future.getDate() + days);
    const futureDate = future.toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('meetings')
      .select('*')
      .gte('scheduled_date', today)
      .lte('scheduled_date', futureDate)
      .eq('status', 'scheduled')
      .order('starts_at', { ascending: true });

    if (error) {
      logger.error('Error getting upcoming meetings', { error });
      throw error;
    }

    return data || [];
  }

  /**
   * Update meeting status
   */
  async updateStatus(id: string, status: string): Promise<Meeting> {
    const { data, error } = await supabase
      .from('meetings')
      .update({ status })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      logger.error('Error updating meeting status', { id, status, error });
      throw error;
    }

    logger.info('Updated meeting status', { meetingId: id, status });
    return data;
  }

  /**
   * Cancel a meeting
   */
  async cancel(id: string): Promise<Meeting> {
    return this.updateStatus(id, 'cancelled');
  }
}

// Singleton instance
let repositoryInstance: SchedulingRepository | null = null;

export function getSchedulingRepository(): SchedulingRepository {
  if (!repositoryInstance) {
    repositoryInstance = new SchedulingRepository();
  }
  return repositoryInstance;
}
