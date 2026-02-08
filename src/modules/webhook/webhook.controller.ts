import { Request, Response } from 'express';
import { getWebhookService, WebhookService } from './webhook.service.js';
import {
  EvolutionWebhookPayload,
  processWebhookPayload,
  WebhookEvent,
} from './webhook.types.js';
import { createLogger } from '../../shared/utils/logger.js';
import { asyncHandler } from '../../shared/middleware/error-handler.js';
import { getEvolutionService } from '../whatsapp/evolution.service.js';
import { getAudioService } from '../ai/audio.service.js';
import { getPdfService } from '../ai/pdf.service.js';
import { getConversationService } from '../conversation/conversation.service.js';
import { getLeadService } from '../lead/lead.service.js';

const logger = createLogger('webhook-controller');

export class WebhookController {
  private service: WebhookService;

  constructor() {
    this.service = getWebhookService();
  }

  /**
   * Handle incoming webhook from Evolution API
   */
  handleMessage = (req: Request, res: Response): void => {
    const payload = req.body as EvolutionWebhookPayload;

    logger.debug('Received webhook', {
      event: payload.event,
      instance: payload.instance,
    });

    // Acknowledge webhook immediately (Evolution expects quick response)
    res.status(200).json({ received: true });

    // Only process message upsert events
    if (payload.event !== WebhookEvent.MESSAGES_UPSERT) {
      logger.debug('Ignoring non-message event', { event: payload.event });
      return;
    }

    // Process the payload
    const message = processWebhookPayload(payload);

    if (!message) {
      logger.debug('No processable message in payload');
      return;
    }

    // Check if this is a message from the human operator (fromMe = true)
    if (message.isFromMe) {
      // Just log the message from operator, no special handling needed anymore
      this.logHumanMessage(message.phoneNumber, message.content);
      return;
    }

    // Handle audio messages - transcribe first
    if (message.content === '[audio]') {
      this.handleAudioMessage(payload, message.phoneNumber, message.pushName);
      return;
    }

    // Handle image messages
    if (message.content === '[image]') {
      this.handleImageMessage(payload, message.phoneNumber, message.pushName);
      return;
    }

    // Handle PDF messages - extract text first
    if (message.content === '[pdf]') {
      this.handlePdfMessage(payload, message.phoneNumber, message.pushName);
      return;
    }

    // Handle the message asynchronously
    this.service
      .handleIncomingMessage(message.phoneNumber, message.content, message.pushName)
      .catch((error) => {
        logger.error('Error handling message', {
          phoneNumber: message.phoneNumber,
          error,
        });
      });
  };

  /**
   * Log message sent by human operator
   */
  private async logHumanMessage(phoneNumber: string, content: string): Promise<void> {
    try {
      const leadService = getLeadService();
      const conversationService = getConversationService();

      // Get or create lead
      const lead = await leadService.getOrCreateFromMessage(phoneNumber);

      // Save the human message as 'assistant' (so it appears in conversation history)
      await conversationService.saveAssistantMessage(lead.id, content);

      logger.info('Human message logged', {
        leadId: lead.id,
        phoneNumber,
        messageContent: content.substring(0, 50),
      });
    } catch (error) {
      logger.error('Error logging human operator message', { phoneNumber, error });
    }
  }

  /**
   * Handle audio message: download, transcribe, and process as text
   */
  private async handleAudioMessage(
    payload: EvolutionWebhookPayload,
    phoneNumber: string,
    pushName?: string
  ): Promise<void> {
    const messageId = payload.data.key.id;

    logger.info('Processing audio message', { phoneNumber, messageId });

    try {
      // 1. Download audio from Evolution API
      const evolutionService = getEvolutionService();
      const mediaData = await evolutionService.downloadMedia(messageId, phoneNumber);

      if (!mediaData) {
        logger.warn('Failed to download audio, sending fallback message');
        await evolutionService.sendMessage(
          phoneNumber,
          'Desculpa, não consegui ouvir o áudio. Pode digitar por favor? 🙏'
        );
        return;
      }

      // 2. Transcribe audio using OpenAI
      const audioService = getAudioService();
      const transcription = await audioService.transcribeAudio(
        mediaData.base64,
        mediaData.mimetype
      );

      if (!transcription.success || !transcription.text) {
        logger.warn('Failed to transcribe audio', { error: transcription.error });
        await evolutionService.sendMessage(
          phoneNumber,
          'Não consegui entender o áudio. Pode repetir ou digitar? 😅'
        );
        return;
      }

      logger.info('Audio transcribed, processing as text', {
        phoneNumber,
        transcribedText: transcription.text.substring(0, 100),
      });

      // 3. Process transcribed text as normal message
      await this.service.handleIncomingMessage(
        phoneNumber,
        transcription.text,
        pushName
      );
    } catch (error) {
      logger.error('Error processing audio message', { phoneNumber, error });
    }
  }

  /**
   * Handle image message: download and process with Vision
   */
  private async handleImageMessage(
    payload: EvolutionWebhookPayload,
    phoneNumber: string,
    pushName?: string
  ): Promise<void> {
    const messageId = payload.data.key.id;

    logger.info('Processing image message', { phoneNumber, messageId });

    try {
      // 1. Download image from Evolution API
      const evolutionService = getEvolutionService();
      const mediaData = await evolutionService.downloadMedia(messageId, phoneNumber);

      if (!mediaData) {
        logger.warn('Failed to download image, sending fallback message');
        await evolutionService.sendMessage(
          phoneNumber,
          'Desculpa, não consegui baixar a imagem. Pode reenviar? 🙏'
        );
        return;
      }

      logger.info('Image downloaded, passing to service', {
        phoneNumber,
        mimetype: mediaData.mimetype,
        dataLength: mediaData.base64.length
      });

      // 2. Process message with empty text but with media data
      await this.service.handleIncomingMessage(
        phoneNumber,
        '', // Empty text for image-only message (can be captioned later if needed)
        pushName,
        {
          data: mediaData.base64,
          mimetype: mediaData.mimetype
        }
      );
    } catch (error) {
      logger.error('Error processing image message', { phoneNumber, error });
    }
  }

  /**
   * Handle PDF message: download, extract text, and process
   */
  private async handlePdfMessage(
    payload: EvolutionWebhookPayload,
    phoneNumber: string,
    pushName?: string
  ): Promise<void> {
    const messageId = payload.data.key.id;

    logger.info('Processing PDF message', { phoneNumber, messageId });

    try {
      // 1. Download PDF from Evolution API
      const evolutionService = getEvolutionService();
      const mediaData = await evolutionService.downloadMedia(messageId, phoneNumber);

      if (!mediaData) {
        logger.warn('Failed to download PDF, sending fallback message');
        await evolutionService.sendMessage(
          phoneNumber,
          'Desculpa, não consegui abrir o PDF. Pode me enviar o conteúdo em texto ou foto? 🙏'
        );
        return;
      }

      // 2. Extract text from PDF
      const pdfService = getPdfService();
      const extraction = await pdfService.extractText(mediaData.base64);

      // If extraction failed OR returned no text (likely scanned PDF)
      if (!extraction.success || !extraction.text || extraction.text.trim().length === 0) {
        logger.warn('Failed to extract PDF text (possibly scanned)', { error: extraction.error });

        // CRITICAL STRATEGY: Ask for image instead!
        await evolutionService.sendMessage(
          phoneNumber,
          'Não consegui ler o texto desse PDF (pode ser uma imagem digitalizada). 📸\n\nPor favor, tire um print ou foto dele e me mande aqui! Eu consigo ler imagens! 😉'
        );
        return;
      }

      logger.info('PDF text extracted, processing as message', {
        phoneNumber,
        pageCount: extraction.pageCount,
        textLength: extraction.text.length,
      });

      // 3. Process extracted text as normal message with context prefix
      const prefixedContent = `[Conteúdo do PDF enviado pelo usuário]:\n${extraction.text}`;
      await this.service.handleIncomingMessage(
        phoneNumber,
        prefixedContent,
        pushName
      );
    } catch (error) {
      logger.error('Error processing PDF message', { phoneNumber, error });
    }
  }

  /**
   * Simple test endpoint for webhook
   */
  test = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    res.json({
      status: 'ok',
      message: 'Webhook endpoint is working',
      bufferSize: this.service.getBufferService().getBufferSize(),
    });
  });
}

// Singleton instance
let controllerInstance: WebhookController | null = null;

export function getWebhookController(): WebhookController {
  if (!controllerInstance) {
    controllerInstance = new WebhookController();
  }
  return controllerInstance;
}
