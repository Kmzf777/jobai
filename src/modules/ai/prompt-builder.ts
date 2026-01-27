import { getSystemPrompt, buildContextSection } from './system-prompt.js';
import { ConversationContext } from '../conversation/conversation.service.js';
import { ConversationMessage } from '../conversation/conversation.repository.js';

export interface PromptBuilderParams {
  context: ConversationContext;
  userMessage: string;
  availableSlots?: string[];
}

export interface BuiltPrompt {
  systemPrompt: string;
  conversationHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  userMessage: string;
}

/**
 * Builds the complete prompt for Gemini API
 */
export function buildPrompt(params: PromptBuilderParams): BuiltPrompt {
  const { context, userMessage, availableSlots } = params;
  const { lead, history, isFirstContact } = context;

  // Build system prompt with context
  const baseSystemPrompt = getSystemPrompt();
  const contextSection = buildContextSection({
    leadName: lead.name || lead.push_name,
    leadCompany: lead.company,
    leadInterest: lead.interest,
    isFirstContact,
    availableSlots,
  });

  const systemPrompt = contextSection
    ? `${baseSystemPrompt}\n\n${contextSection}`
    : baseSystemPrompt;

  // Convert history to Gemini format
  const conversationHistory = convertHistoryToGeminiFormat(history);

  return {
    systemPrompt,
    conversationHistory,
    userMessage,
  };
}

/**
 * Converts our message history to Gemini's expected format
 */
function convertHistoryToGeminiFormat(
  history: ConversationMessage[]
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  return history.map((msg) => ({
    role: msg.role === 'user' ? 'user' : 'model',
    parts: [{ text: msg.content }],
  }));
}
