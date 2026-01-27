import { getLeadService, LeadService } from '../lead/lead.service.js';
import { getConversationService, ConversationService } from '../conversation/conversation.service.js';
import { getGeminiService, GeminiService } from '../ai/gemini.service.js';
import { getSchedulingService, SchedulingService } from '../scheduling/scheduling.service.js';
import { getEvolutionService, EvolutionService } from '../whatsapp/evolution.service.js';
import { getBufferService, MessageBufferService, BufferedMessage } from '../message-buffer/buffer.service.js';
import { createLogger } from '../../shared/utils/logger.js';
import { formatDateBR, getNow } from '../../shared/utils/date-utils.js';

const logger = createLogger('webhook-service');

export class WebhookService {
  private leadService: LeadService;
  private conversationService: ConversationService;
  private geminiService: GeminiService;
  private schedulingService: SchedulingService;
  private evolutionService: EvolutionService;
  private bufferService: MessageBufferService;
  private processing: Set<string> = new Set();

  constructor() {
    this.leadService = getLeadService();
    this.conversationService = getConversationService();
    this.geminiService = getGeminiService();
    this.schedulingService = getSchedulingService();
    this.evolutionService = getEvolutionService();
    this.bufferService = getBufferService();

    // Listen for buffered messages
    this.bufferService.on('messages-ready', (message: BufferedMessage) => {
      this.processBufferedMessage(message).catch((error) => {
        logger.error('Error processing buffered message', { error });
      });
    });

    logger.info('Webhook service initialized');
  }

  /**
   * Handle an incoming message (add to buffer)
   */
  async handleIncomingMessage(
    phoneNumber: string,
    content: string,
    pushName?: string
  ): Promise<void> {
    logger.info('Received message', {
      from: phoneNumber,
      contentLength: content.length,
      pushName,
    });

    // Check if this is a first-time contact by looking up the lead in the database
    const existingLead = await this.leadService.getByPhone(phoneNumber);
    const isFirstMessage = existingLead === null;

    logger.debug('Determined first message status', {
      phoneNumber,
      isFirstMessage,
      existingLeadId: existingLead?.id,
    });

    // Add to buffer (will be processed after debounce period)
    // First messages get the normal buffer time, returning contacts get +5 seconds
    this.bufferService.addMessage(phoneNumber, content, pushName, isFirstMessage);
  }

  /**
   * Process accumulated messages after buffer flush
   */
  private async processBufferedMessage(message: BufferedMessage): Promise<void> {
    const { phoneNumber, content, pushName } = message;

    // Prevent duplicate processing
    if (this.processing.has(phoneNumber)) {
      logger.warn('Already processing message for this number', { phoneNumber });
      return;
    }

    this.processing.add(phoneNumber);

    try {
      logger.info('Processing buffered message', {
        phoneNumber,
        contentLength: content.length,
      });

      // Show typing indicator
      await this.evolutionService.setTyping(phoneNumber, 5000);

      // Get or create lead
      const lead = await this.leadService.getOrCreateFromMessage(phoneNumber, pushName);

      // BLOCK: Ignore leads that already have a scheduled meeting
      if (lead.status === 'scheduled') {
        logger.info('Lead already has scheduled meeting, ignoring message', { phoneNumber, leadId: lead.id });
        return;
      }

      // Get conversation context
      const context = await this.conversationService.getContext(lead);

      // Check for unsupported media content (image, video, document without text)
      const unsupportedMediaMarkers = ['[image]', '[video]', '[document]', '[unsupported]'];
      const isUnsupportedMedia = unsupportedMediaMarkers.some(marker =>
        content.trim() === marker || content.split('\n').every(line => unsupportedMediaMarkers.includes(line.trim()))
      );

      if (isUnsupportedMedia) {
        logger.info('Unsupported media received, sending fallback response', {
          phoneNumber,
          content,
          leadId: lead.id
        });

        // Send friendly response asking for text or audio
        await this.evolutionService.sendMessage(
          phoneNumber,
          'Ops, não estou conseguindo abrir a imagem. Você poderia me falar por mensagem ou áudio, por favor?'
        );

        // Save the exchange for context
        await this.conversationService.saveExchange(
          lead.id,
          content,
          'Ops, não estou conseguindo abrir a imagem. Você poderia me falar por mensagem ou áudio, por favor?'
        );

        return;
      }

      // Get available slots for today
      const today = formatDateBR(getNow());
      const availableSlots = await this.schedulingService.getAvailableSlotsForDate(today);


      // Generate AI response
      const { response } = await this.geminiService.generateResponse({
        context,
        userMessage: content,
        availableSlots: availableSlots.slice(0, 5), // Only show first 5 slots
      });

      // Prepare history for extraction (including current message)
      const extractionHistory = context.history.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));
      extractionHistory.push({ role: 'user', parts: [{ text: content }] });

      const todayStr = getNow().toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });

      // Extract data using LLM
      const extractedData = await this.geminiService.extractLeadData(extractionHistory, todayStr);

      // Update lead info if extracted
      if (extractedData.name || extractedData.company || extractedData.interest) {
        await this.leadService.updateLead(lead.id, {
          name: extractedData.name || undefined,
          company: extractedData.company || undefined,
          interest: extractedData.interest || undefined
        });
        logger.info('Lead info updated from extraction', { leadId: lead.id, extractedData });
      }

      let finalResponse = response;

      // Check for scheduling intent and handle it
      if (extractedData.schedulingIntent?.hasIntent && extractedData.schedulingIntent.date && extractedData.schedulingIntent.time) {
        finalResponse = await this.handleScheduling(
          lead.id,
          extractedData.schedulingIntent.date,
          extractedData.schedulingIntent.time,
          response
        );
      }

      // Save the exchange
      await this.conversationService.saveExchange(lead.id, content, finalResponse);

      // Send response as separate messages with typing delay
      await this.evolutionService.sendSplitMessages(phoneNumber, finalResponse);

      // DEBUG: Log response to file
      try {
        const fs = await import('fs');
        fs.appendFileSync('responses.log', `[${phoneNumber}] Bot: ${finalResponse}\n\n`);
      } catch (e) { console.error('Error writing debug log', e); }





      // Prune old messages if needed
      await this.conversationService.pruneIfNeeded(lead.id);

      logger.info('Message processed successfully', {
        phoneNumber,
        leadId: lead.id,
      });
    } catch (error) {
      logger.error('Error processing message', {
        phoneNumber,
        error,
      });

      // Send error message to user
      try {
        await this.evolutionService.sendMessage(
          phoneNumber,
          'Desculpe, tive um problema ao processar sua mensagem. Pode tentar novamente?'
        );
      } catch (sendError) {
        logger.error('Error sending error message', { sendError });
      }
    } finally {
      this.processing.delete(phoneNumber);
    }
  }

  /**
   * Handle scheduling logic
   */
  private async handleScheduling(
    leadId: string,
    date: string,
    time: string,
    originalAiResponse: string
  ): Promise<string> {
    logger.info('Attempting to schedule', { leadId, date, time });

    // Try to schedule the meeting
    const result = await this.schedulingService.scheduleMeeting(
      leadId,
      date,
      time
    );

    if (result.success && result.meeting) {
      // Update lead status
      await this.leadService.updateStatus(leadId, 'scheduled');

      // Format success message WITHOUT the meeting link (will be sent manually)
      const formattedDate = formatDateBR(result.meeting.starts_at as unknown as Date || new Date(result.meeting.scheduled_date + 'T' + result.meeting.start_time));
      const formattedTime = result.meeting.start_time.substring(0, 5);

      return `Perfeito! Então ficou agendado para ${formattedDate} às ${formattedTime} 😊\n\nNossa conversa será via Google Meet. O link será enviado em breve!\n\nTe mando um lembrete 15 minutos antes. Até lá! 👋`;
    }

    if (result.suggestedSlots && result.suggestedSlots.length > 0) {
      // If there's a conflict, suggest alternatives
      const suggestions = result.suggestedSlots.slice(0, 3).join(', ');
      return `${result.error} Que tal um desses horarios: ${suggestions}?`;
    }

    // If scheduling failed without suggestions, return original response or generic error
    logger.warn('Scheduling failed', { result });
    return originalAiResponse;
  }

  /**
   * Get the buffer service (for testing or monitoring)
   */
  getBufferService(): MessageBufferService {
    return this.bufferService;
  }
}

// Singleton instance
let serviceInstance: WebhookService | null = null;

export function getWebhookService(): WebhookService {
  if (!serviceInstance) {
    serviceInstance = new WebhookService();
  }
  return serviceInstance;
}
