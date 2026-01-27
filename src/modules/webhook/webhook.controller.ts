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

    // Handle audio messages - transcribe first
    if (message.content === '[audio]') {
      this.handleAudioMessage(payload, message.phoneNumber, message.pushName);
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

      // 2. Transcribe audio using Gemini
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
