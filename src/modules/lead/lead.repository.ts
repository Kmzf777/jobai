import { supabase } from '../../config/supabase.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('lead-repository');

export interface Lead {
  id: string;
  phone_number: string;
  name: string | null;
  push_name: string | null;
  company: string | null;
  interest: string | null;
  conversation_summary: string | null;
  status: string;
  first_contact_at: string;
  last_interaction_at: string;
  created_at: string;
  updated_at: string;
}

export interface CreateLeadData {
  phone_number: string;
  push_name?: string;
  name?: string;
}

export interface UpdateLeadData {
  name?: string;
  push_name?: string;
  company?: string;
  interest?: string;
  conversation_summary?: string;
  status?: string;
  last_interaction_at?: string;
}

export class LeadRepository {
  /**
   * Find a lead by phone number
   */
  async findByPhone(phoneNumber: string): Promise<Lead | null> {
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('phone_number', phoneNumber)
      .single();

    if (error && error.code !== 'PGRST116') {
      logger.error('Error finding lead by phone', { phoneNumber, error });
      throw error;
    }

    return data;
  }

  /**
   * Find a lead by ID
   */
  async findById(id: string): Promise<Lead | null> {
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') {
      logger.error('Error finding lead by id', { id, error });
      throw error;
    }

    return data;
  }

  /**
   * Create a new lead
   */
  async create(data: CreateLeadData): Promise<Lead> {
    const { data: lead, error } = await supabase
      .from('leads')
      .insert({
        phone_number: data.phone_number,
        push_name: data.push_name || null,
        name: data.name || null,
        status: 'new',
      })
      .select()
      .single();

    if (error) {
      logger.error('Error creating lead', { data, error });
      throw error;
    }

    logger.info('Created new lead', { leadId: lead.id, phone: data.phone_number });
    return lead;
  }

  /**
   * Update a lead
   */
  async update(id: string, data: UpdateLeadData): Promise<Lead> {
    const { data: lead, error } = await supabase
      .from('leads')
      .update({
        ...data,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      logger.error('Error updating lead', { id, data, error });
      throw error;
    }

    logger.debug('Updated lead', { leadId: id });
    return lead;
  }

  /**
   * Update the last interaction timestamp
   */
  async updateLastInteraction(id: string): Promise<void> {
    const { error } = await supabase
      .from('leads')
      .update({
        last_interaction_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      logger.error('Error updating last interaction', { id, error });
      throw error;
    }
  }

  /**
   * Find or create a lead by phone number
   */
  async findOrCreate(phoneNumber: string, pushName?: string): Promise<Lead> {
    let lead = await this.findByPhone(phoneNumber);

    if (!lead) {
      lead = await this.create({
        phone_number: phoneNumber,
        push_name: pushName,
      });
    } else if (pushName && !lead.push_name) {
      // Update push_name if we have it now but didn't before
      lead = await this.update(lead.id, { push_name: pushName });
    }

    return lead;
  }
}

// Singleton instance
let repositoryInstance: LeadRepository | null = null;

export function getLeadRepository(): LeadRepository {
  if (!repositoryInstance) {
    repositoryInstance = new LeadRepository();
  }
  return repositoryInstance;
}
