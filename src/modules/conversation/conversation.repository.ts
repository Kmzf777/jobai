import { supabase } from '../../config/supabase.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('conversation-repository');

export interface ConversationMessage {
  id: string;
  lead_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface CreateMessageData {
  lead_id: string;
  role: 'user' | 'assistant';
  content: string;
}

export class ConversationRepository {
  /**
   * Get conversation history for a lead
   * Returns messages in chronological order (oldest first)
   */
  async getHistory(leadId: string, limit: number = 20): Promise<ConversationMessage[]> {
    const { data, error } = await supabase
      .from('conversation_messages')
      .select('*')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      logger.error('Error fetching conversation history', { leadId, error });
      throw error;
    }

    // Return in chronological order
    return (data || []).reverse();
  }

  /**
   * Add a message to the conversation
   */
  async addMessage(data: CreateMessageData): Promise<ConversationMessage> {
    const { data: message, error } = await supabase
      .from('conversation_messages')
      .insert({
        lead_id: data.lead_id,
        role: data.role,
        content: data.content,
      })
      .select()
      .single();

    if (error) {
      logger.error('Error adding message', { data, error });
      throw error;
    }

    logger.debug('Added message to conversation', {
      leadId: data.lead_id,
      role: data.role,
      contentLength: data.content.length,
    });

    return message;
  }

  /**
   * Add user and assistant messages as a pair
   */
  async addExchange(
    leadId: string,
    userContent: string,
    assistantContent: string
  ): Promise<void> {
    const { error } = await supabase.from('conversation_messages').insert([
      { lead_id: leadId, role: 'user', content: userContent },
      { lead_id: leadId, role: 'assistant', content: assistantContent },
    ]);

    if (error) {
      logger.error('Error adding exchange', { leadId, error });
      throw error;
    }

    logger.debug('Added exchange to conversation', { leadId });
  }

  /**
   * Get the count of messages for a lead
   */
  async getMessageCount(leadId: string): Promise<number> {
    const { count, error } = await supabase
      .from('conversation_messages')
      .select('*', { count: 'exact', head: true })
      .eq('lead_id', leadId);

    if (error) {
      logger.error('Error counting messages', { leadId, error });
      throw error;
    }

    return count || 0;
  }

  /**
   * Delete old messages beyond a certain limit
   * Keeps the most recent messages
   */
  async pruneOldMessages(leadId: string, keepCount: number = 50): Promise<number> {
    // First get IDs of messages to keep
    const { data: recentMessages } = await supabase
      .from('conversation_messages')
      .select('id')
      .eq('lead_id', leadId)
      .order('created_at', { ascending: false })
      .limit(keepCount);

    if (!recentMessages || recentMessages.length === 0) {
      return 0;
    }

    const keepIds = recentMessages.map((m) => m.id);

    // Delete messages not in the keep list
    const { error, count } = await supabase
      .from('conversation_messages')
      .delete({ count: 'exact' })
      .eq('lead_id', leadId)
      .not('id', 'in', `(${keepIds.join(',')})`);

    if (error) {
      logger.error('Error pruning messages', { leadId, error });
      throw error;
    }

    if (count && count > 0) {
      logger.info('Pruned old messages', { leadId, deletedCount: count });
    }

    return count || 0;
  }
}

// Singleton instance
let repositoryInstance: ConversationRepository | null = null;

export function getConversationRepository(): ConversationRepository {
  if (!repositoryInstance) {
    repositoryInstance = new ConversationRepository();
  }
  return repositoryInstance;
}
