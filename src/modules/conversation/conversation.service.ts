import {
  ConversationRepository,
  ConversationMessage,
  getConversationRepository,
} from './conversation.repository.js';
import { Lead } from '../lead/lead.repository.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('conversation-service');

export interface ConversationContext {
  lead: Lead;
  history: ConversationMessage[];
  isFirstContact: boolean;
}

export class ConversationService {
  private repository: ConversationRepository;
  private readonly MAX_HISTORY_LENGTH = 20;

  constructor(repository?: ConversationRepository) {
    this.repository = repository || getConversationRepository();
  }

  /**
   * Get conversation context for a lead
   */
  async getContext(lead: Lead): Promise<ConversationContext> {
    const history = await this.repository.getHistory(lead.id, this.MAX_HISTORY_LENGTH);

    const isFirstContact = history.length === 0;

    logger.debug('Got conversation context', {
      leadId: lead.id,
      historyLength: history.length,
      isFirstContact,
    });

    return {
      lead,
      history,
      isFirstContact,
    };
  }

  /**
   * Format conversation history for the AI prompt
   */
  formatHistoryForPrompt(history: ConversationMessage[]): string {
    if (history.length === 0) {
      return '';
    }

    return history
      .map((msg) => {
        const role = msg.role === 'user' ? 'Usuario' : 'Julia';
        return `${role}: ${msg.content}`;
      })
      .join('\n\n');
  }

  /**
   * Save a user message
   */
  async saveUserMessage(leadId: string, content: string): Promise<ConversationMessage> {
    return this.repository.addMessage({
      lead_id: leadId,
      role: 'user',
      content,
    });
  }

  /**
   * Save an assistant message
   */
  async saveAssistantMessage(leadId: string, content: string): Promise<ConversationMessage> {
    return this.repository.addMessage({
      lead_id: leadId,
      role: 'assistant',
      content,
    });
  }

  /**
   * Save both user and assistant messages from an exchange
   */
  async saveExchange(leadId: string, userMessage: string, assistantMessage: string): Promise<void> {
    await this.repository.addExchange(leadId, userMessage, assistantMessage);
  }

  /**
   * Prune old messages if the conversation is getting too long
   */
  async pruneIfNeeded(leadId: string): Promise<void> {
    const count = await this.repository.getMessageCount(leadId);

    if (count > this.MAX_HISTORY_LENGTH * 2) {
      await this.repository.pruneOldMessages(leadId, this.MAX_HISTORY_LENGTH);
    }
  }

  /**
   * Get the last assistant message (for retry scenarios)
   */
  async getLastAssistantMessage(leadId: string): Promise<ConversationMessage | null> {
    const history = await this.repository.getHistory(leadId, 1);

    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].role === 'assistant') {
        return history[i];
      }
    }

    return null;
  }
}

// Singleton instance
let serviceInstance: ConversationService | null = null;

export function getConversationService(): ConversationService {
  if (!serviceInstance) {
    serviceInstance = new ConversationService();
  }
  return serviceInstance;
}
