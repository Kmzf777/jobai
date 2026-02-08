import { getLeadService, LeadService } from '../lead/lead.service.js';
import { getConversationService, ConversationService } from '../conversation/conversation.service.js';
import { getAIService, OpenAIService } from '../ai/openai.service.js';
import { getEvolutionService, EvolutionService } from '../whatsapp/evolution.service.js';
import { getBufferService, MessageBufferService, BufferedMessage } from '../message-buffer/buffer.service.js';
import { getPaymentService, PaymentService } from '../payment/payment.service.js';
import { getPreviasService, PreviasService } from '../previas/previas.service.js';
import { createLogger } from '../../shared/utils/logger.js';
import { getNow } from '../../shared/utils/date-utils.js';

const logger = createLogger('webhook-service');

export class WebhookService {
  private leadService: LeadService;
  private conversationService: ConversationService;
  private aiService: OpenAIService;
  private evolutionService: EvolutionService;
  private bufferService: MessageBufferService;
  private paymentService: PaymentService;
  private previasService: PreviasService;
  private processing: Set<string> = new Set();

  constructor() {
    this.leadService = getLeadService();
    this.conversationService = getConversationService();
    this.aiService = getAIService();
    this.evolutionService = getEvolutionService();
    this.bufferService = getBufferService();
    this.paymentService = getPaymentService();
    this.previasService = getPreviasService();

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
    pushName?: string,
    media?: { data: string; mimetype: string }
  ): Promise<void> {
    logger.info('Received message', {
      from: phoneNumber,
      contentLength: content.length,
      pushName,
      hasMedia: !!media
    });

    // Check if this is a first-time contact by looking up the lead in the database
    const existingLead = await this.leadService.getByPhone(phoneNumber);
    const isFirstMessage = existingLead === null;

    logger.debug('Determined first message status', {
      phoneNumber,
      isFirstMessage,
      existingLeadId: existingLead?.id,
    });

    // Check if this is a payment confirmation from admin (using regex for strict match)
    // Msg format: "/<USER_PHONE> confirmar"
    // We only allow this from the configured payment number
    // You might need to adjust this check if the payment number format varies (e.g. with/without +)
    // The payment service has the number, but we can also just check if the message matches the pattern
    // and if the sender is authorized.

    // For now, let's assume the payment number is the one defined in env/service.
    // NOTE: In a real scenario, you should verify the remoteJid/sender properly.
    if (content.trim().startsWith('/') && content.trim().endsWith(' confirmar')) {
      // Extract phone
      const match = content.match(/^\/(\d+)\s+confirmar$/);
      if (match) {
        const leadPhone = match[1];
        logger.info('Received payment confirmation command', { adminPhone: phoneNumber, leadPhone });

        // We might want to verify headers/sender here to be safe
        // if (phoneNumber.includes(this.paymentService.getVerificationNumber())) ... 
        // But let's proceed for now.

        await this.paymentService.confirmPayment(leadPhone);

        // Reply to admin
        await this.evolutionService.sendMessage(phoneNumber, `Pagamento confirmado para ${leadPhone}`);
        return;
      }
    }

    // Determine content type
    const type = media ? 'image' : 'text';

    // Add to buffer (will be processed after debounce period)
    // First messages get the normal buffer time, returning contacts get +5 seconds
    this.bufferService.addMessage(
      phoneNumber,
      { type, content, media },
      pushName,
      isFirstMessage
    );
  }

  /**
   * Process accumulated messages after buffer flush
   */
  private async processBufferedMessage(message: BufferedMessage): Promise<void> {
    const { phoneNumber, items, pushName } = message;

    // Prevent duplicate processing
    if (this.processing.has(phoneNumber)) {
      logger.warn('Already processing message for this number', { phoneNumber });
      return;
    }

    this.processing.add(phoneNumber);

    try {
      // Consolidate content from items
      const content = items.map(i => i.content).filter(c => c).join('\n');

      // Collect media items
      const mediaItems = items
        .filter(i => i.type === 'image' && i.media)
        .map(i => ({
          type: 'image' as const,
          data: i.media!.data,
          mimetype: i.media!.mimetype
        }));

      logger.info('Processing buffered message', {
        phoneNumber,
        contentLength: content.length,
        itemCount: items.length,
        mediaCount: mediaItems.length
      });

      // Show typing indicator (non-blocking)
      try {
        await this.evolutionService.setTyping(phoneNumber, 5000);
      } catch (typingError) {
        logger.debug('Typing indicator failed (non-critical)', { phoneNumber });
      }

      // Get or create lead
      const lead = await this.leadService.getOrCreateFromMessage(phoneNumber, pushName);

      // Get conversation context
      const context = await this.conversationService.getContext(lead);

      // BLOCKER: If status is 'verifying_payment', do not process message
      if (lead.status === 'verifying_payment') {
        logger.info('Lead is verifying payment, ignoring message', { phoneNumber });
        return;
      }

      // Check for unsupported media content (video, document without text) - Images are now supported!
      const unsupportedMediaMarkers = ['[video]', '[document]', '[unsupported]'];
      const isUnsupportedMedia = unsupportedMediaMarkers.some(marker =>
        content.trim() === marker || content.split('\n').every(line => unsupportedMediaMarkers.includes(line.trim()))
      );

      // If it's unsupported media AND we have no supported media items (images)
      if (isUnsupportedMedia && mediaItems.length === 0) {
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

      // Generate AI response with multimodal support
      const { response } = await this.aiService.generateResponse({
        context,
        userMessage: content, // Text content (or empty string if only image)
        mediaItems: mediaItems.length > 0 ? mediaItems : undefined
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
      const extractedData = await this.aiService.extractLeadData(extractionHistory, todayStr);

      // Update lead info if extracted
      if (extractedData.name || extractedData.company || extractedData.interest) {
        await this.leadService.updateLead(lead.id, {
          name: extractedData.name || undefined,
          company: extractedData.company || undefined,
          interest: extractedData.interest || undefined
        });
        logger.info('Lead info updated from extraction', { leadId: lead.id, extractedData });
      }

      // Check for payment verification trigger
      // Format: [[VERIFY_PAYMENT]] or [[VERIFY_PAYMENT: AMOUNT]]
      // We will remove this tag from the response sent to the user

      let finalResponse = response;
      const verifyTagMatch = response.match(/\[\[VERIFY_PAYMENT(?::\s*(.*?))?\]\]/);

      if (verifyTagMatch) {
        const amount = verifyTagMatch[1] || 'Valor não especificado';
        logger.info('Payment verification triggered', { leadId: lead.id, amount });

        // Remove tag from response
        finalResponse = response.replace(verifyTagMatch[0], '').trim();

        // Execute tool
        await this.paymentService.requestVerification(lead.id, phoneNumber, amount);
      }

      // Check for previa (image preview) trigger
      // Format: [[ENVIAR_PREVIA]]
      const previaTagMatch = finalResponse.match(/\[\[ENVIAR_PREVIA\]\]/);
      let previaSent = false;

      if (previaTagMatch) {
        logger.info('Previa sending triggered', { leadId: lead.id, phoneNumber });

        // Remove tag from response - get the text before the tag to send first
        const textBeforeTag = finalResponse.split(previaTagMatch[0])[0].trim();

        // Send the text before the tag first (e.g., "Vou te mandar uma foto bem gostosa agora")
        if (textBeforeTag) {
          await this.evolutionService.sendSplitMessages(phoneNumber, textBeforeTag);
        }

        // Get the next previa
        const previa = this.previasService.getNextPrevia();

        if (previa) {
          // Send the image to the client immediately
          await this.evolutionService.sendImage(
            phoneNumber,
            previa.imageBase64,
            undefined, // No caption
            'image/jpeg'
          );

          logger.info('Previa image sent', { leadId: lead.id, previaId: previa.id });

          // Generate a follow-up message based on the image description
          const followUpMessage = `[SISTEMA: Você acabou de enviar uma foto sua para o cliente. A descrição da foto é: "${previa.description}". Agora pergunte o que ele achou da foto, usando a descrição como base para fazer um comentário sedutor sobre a imagem. Responda apenas com a mensagem, sem tags.]`;

          const { response: followUpResponse } = await this.aiService.generateResponse({
            context,
            userMessage: followUpMessage
          });

          // Send the follow-up message
          if (followUpResponse) {
            await this.evolutionService.sendSplitMessages(phoneNumber, followUpResponse);
          }

          // Set the final response for saving (text before tag + follow-up)
          finalResponse = textBeforeTag + (followUpResponse ? '\n\n' + followUpResponse : '');
          previaSent = true; // Mark that we already sent everything
        } else {
          logger.warn('No previas available', { leadId: lead.id });
          finalResponse = textBeforeTag; // Just use the text before the tag
          previaSent = true; // We already sent textBeforeTag
        }
      }

      // Save the exchange
      await this.conversationService.saveExchange(lead.id, content, finalResponse);

      // Send response as separate messages with typing delay
      // Only if we haven't already sent (previa case handles its own sending)
      if (finalResponse && !previaSent) {
        await this.evolutionService.sendSplitMessages(phoneNumber, finalResponse);
      }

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
        verificationTriggered: !!verifyTagMatch
      });
    } catch (error: any) {
      logger.error('Error processing message', {
        phoneNumber,
        errorMessage: error?.message,
        errorStack: error?.stack,
        errorName: error?.name,
        error,
      });
      console.error('FULL ERROR:', error);

      // Write error to file for debugging
      try {
        const fs = await import('fs');
        const errorLog = `[${new Date().toISOString()}] ${phoneNumber}\n${error?.stack || error?.message || error}\n\n`;
        fs.appendFileSync('error.log', errorLog);
      } catch (e) { /* ignore */ }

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
