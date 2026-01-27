import { LeadRepository, Lead, UpdateLeadData, getLeadRepository } from './lead.repository.js';
import { createLogger } from '../../shared/utils/logger.js';
import { normalizePhoneNumber } from '../../shared/utils/phone-utils.js';

const logger = createLogger('lead-service');

export class LeadService {
  private repository: LeadRepository;

  constructor(repository?: LeadRepository) {
    this.repository = repository || getLeadRepository();
  }

  /**
   * Get or create a lead from an incoming message
   */
  async getOrCreateFromMessage(phoneNumber: string, pushName?: string): Promise<Lead> {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    logger.debug('Getting or creating lead', { phoneNumber: normalizedPhone, pushName });

    const lead = await this.repository.findOrCreate(normalizedPhone, pushName);
    await this.repository.updateLastInteraction(lead.id);

    return lead;
  }

  /**
   * Get a lead by phone number
   */
  async getByPhone(phoneNumber: string): Promise<Lead | null> {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);
    return this.repository.findByPhone(normalizedPhone);
  }

  /**
   * Get a lead by ID
   */
  async getById(id: string): Promise<Lead | null> {
    return this.repository.findById(id);
  }

  /**
   * Update lead information
   */
  async updateLead(id: string, data: UpdateLeadData): Promise<Lead> {
    return this.repository.update(id, data);
  }

  /**
   * Update the lead's name (collected during conversation)
   */
  async updateName(id: string, name: string): Promise<Lead> {
    logger.info('Updating lead name', { leadId: id, name });
    return this.repository.update(id, { name });
  }

  /**
   * Update the lead's company
   */
  async updateCompany(id: string, company: string): Promise<Lead> {
    logger.info('Updating lead company', { leadId: id, company });
    return this.repository.update(id, { company });
  }

  /**
   * Update the lead's interest
   */
  async updateInterest(id: string, interest: string): Promise<Lead> {
    logger.info('Updating lead interest', { leadId: id, interest });
    return this.repository.update(id, { interest });
  }

  /**
   * Update conversation summary
   */
  async updateSummary(id: string, summary: string): Promise<Lead> {
    return this.repository.update(id, { conversation_summary: summary });
  }

  /**
   * Update lead status
   */
  async updateStatus(id: string, status: string): Promise<Lead> {
    logger.info('Updating lead status', { leadId: id, status });
    return this.repository.update(id, { status });
  }

  /**
   * Get the display name for a lead
   * Prefers name over push_name, falls back to phone number
   */
  getDisplayName(lead: Lead): string {
    return lead.name || lead.push_name || lead.phone_number;
  }
}

// Singleton instance
let serviceInstance: LeadService | null = null;

export function getLeadService(): LeadService {
  if (!serviceInstance) {
    serviceInstance = new LeadService();
  }
  return serviceInstance;
}
