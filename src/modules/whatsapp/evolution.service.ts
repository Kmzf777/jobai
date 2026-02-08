import axios, { AxiosInstance } from 'axios';
import { env } from '../../config/environment.js';
import { createLogger } from '../../shared/utils/logger.js';
import { createWhatsAppJid } from '../../shared/utils/phone-utils.js';

const logger = createLogger('evolution-service');

export interface SendMessageResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface InstanceStatus {
  connected: boolean;
  state: string;
  name: string;
}

export class EvolutionService {
  private client: AxiosInstance;
  private instanceName: string;

  constructor() {
    this.instanceName = env.EVOLUTION_INSTANCE_NAME;

    this.client = axios.create({
      baseURL: env.EVOLUTION_API_URL,
      headers: {
        'Content-Type': 'application/json',
        apikey: env.EVOLUTION_API_KEY,
      },
      timeout: 30000,
    });

    logger.info('Evolution service initialized', {
      baseURL: env.EVOLUTION_API_URL,
      instance: this.instanceName,
    });
  }

  /**
   * Calculate typing delay based on text length (simulates human typing)
   * ~50ms per character, with min 500ms and max 5000ms
   */
  private calculateTypingDelay(text: string): number {
    const msPerChar = 50;
    const minDelay = 500;
    const maxDelay = 5000;
    const calculatedDelay = text.length * msPerChar;
    return Math.min(Math.max(calculatedDelay, minDelay), maxDelay);
  }

  /**
   * Send a text message via WhatsApp
   * @param phoneNumber - The recipient phone number
   * @param text - The message text
   * @param delay - Optional delay in ms before sending (uses Evolution API native delay)
   */
  async sendMessage(
    phoneNumber: string,
    text: string,
    delay?: number
  ): Promise<SendMessageResult> {
    const jid = createWhatsAppJid(phoneNumber);

    // Use provided delay or calculate based on text length
    const typingDelay = delay ?? this.calculateTypingDelay(text);

    logger.debug('Sending message', {
      to: phoneNumber,
      textLength: text.length,
      delay: typingDelay,
    });

    try {
      const response = await this.client.post(
        `/message/sendText/${this.instanceName}`,
        {
          number: jid,
          text: text,
          delay: typingDelay, // Native Evolution API delay
        }
      );

      logger.info('Message sent successfully', {
        to: phoneNumber,
        messageId: response.data?.key?.id,
        delay: typingDelay,
      });

      return {
        success: true,
        messageId: response.data?.key?.id,
      };
    } catch (error: any) {
      logger.error('Error sending message', {
        to: phoneNumber,
        error: error.message,
        response: error.response?.data,
      });

      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
 * Split text into multiple messages for more natural conversation
 * Separates by double newlines (paragraphs) or long sentences
 */
  splitTextIntoMessages(text: string, maxLength: number = 200): string[] {
    // Normalize all variations of newlines that AI might generate
    // The AI sometimes returns literal \n\n instead of actual newlines
    let normalizedText = text
      // Handle escaped variations first (most specific)
      .replace(/\\\\n\\\\n/g, '\n\n')
      .replace(/\\\\n/g, '\n')
      // Handle literal backslash-n sequences  
      .replace(/\\n\\n/g, '\n\n')
      .replace(/\\n/g, '\n')
      // Clean up any weird spacing around newlines
      .replace(/\n\s*\n/g, '\n\n')
      // Remove excessive newlines (more than 2)
      .replace(/\n{3,}/g, '\n\n');

    // Split by double newlines (paragraphs)
    const paragraphs = normalizedText.split(/\n\n+/).filter((p) => p.trim());

    const messages: string[] = [];

    for (const paragraph of paragraphs) {
      // If paragraph is short enough, add it directly
      if (paragraph.length <= maxLength) {
        messages.push(paragraph.trim());
        continue;
      }

      // Split long paragraphs by sentences
      const sentences = paragraph.split(/(?<=[.!?])\s+/);
      let currentMessage = '';

      for (const sentence of sentences) {
        if ((currentMessage + ' ' + sentence).length <= maxLength) {
          currentMessage = currentMessage
            ? currentMessage + ' ' + sentence
            : sentence;
        } else {
          if (currentMessage) {
            messages.push(currentMessage.trim());
          }
          currentMessage = sentence;
        }
      }

      if (currentMessage) {
        messages.push(currentMessage.trim());
      }
    }

    return messages.filter((m) => m.length > 0);
  }

  /**
   * Send multiple messages in sequence with humanized delays
   * Uses Evolution API native delay for each message
   */
  async sendMessages(
    phoneNumber: string,
    messages: string[]
  ): Promise<SendMessageResult[]> {
    const results: SendMessageResult[] = [];

    logger.info('Sending multiple messages', {
      to: phoneNumber,
      messageCount: messages.length,
    });

    for (let i = 0; i < messages.length; i++) {
      // Each message uses its own calculated delay (native Evolution API)
      const result = await this.sendMessage(phoneNumber, messages[i]);
      results.push(result);

      if (!result.success) {
        logger.warn('Stopped sending messages due to error', {
          to: phoneNumber,
          sentCount: i,
          totalCount: messages.length,
        });
        break;
      }
    }

    return results;
  }

  /**
   * Send a long response as multiple separate messages
   * Splits text and sends each part with typing delay
   */
  async sendSplitMessages(
    phoneNumber: string,
    text: string
  ): Promise<SendMessageResult[]> {
    const messages = this.splitTextIntoMessages(text);

    if (messages.length === 1) {
      // Single message, send normally
      const result = await this.sendMessage(phoneNumber, messages[0]);
      return [result];
    }

    return this.sendMessages(phoneNumber, messages);
  }

  /**
   * Check if the WhatsApp instance is connected
   */
  async checkConnection(): Promise<InstanceStatus> {
    try {
      const response = await this.client.get(
        `/instance/connectionState/${this.instanceName}`
      );

      const state = response.data?.instance?.state || 'unknown';

      return {
        connected: state === 'open',
        state,
        name: this.instanceName,
      };
    } catch (error: any) {
      logger.error('Error checking connection', {
        error: error.message,
      });

      return {
        connected: false,
        state: 'error',
        name: this.instanceName,
      };
    }
  }

  /**
   * Set typing indicator (shows "typing..." in WhatsApp)
   */
  async setTyping(phoneNumber: string, duration: number = 3000): Promise<void> {
    const jid = createWhatsAppJid(phoneNumber);

    try {
      await this.client.post(`/chat/presence/${this.instanceName}`, {
        number: jid,
        presence: 'composing',
      });

      // Reset after duration
      setTimeout(async () => {
        try {
          await this.client.post(`/chat/presence/${this.instanceName}`, {
            number: jid,
            presence: 'paused',
          });
        } catch {
          // Ignore errors on reset
        }
      }, duration);
    } catch (error: any) {
      // Typing indicator is non-critical, just log the error
      logger.debug('Error setting typing indicator', {
        to: phoneNumber,
        error: error.message,
      });
    }
  }

  /**
   * Send an image via WhatsApp (base64)
   * @param phoneNumber - The recipient phone number
   * @param imageBase64 - The base64 encoded image data
   * @param caption - Optional caption for the image
   * @param mimetype - The image mimetype (default: image/jpeg)
   */
  async sendImage(
    phoneNumber: string,
    imageBase64: string,
    caption?: string,
    mimetype: string = 'image/jpeg'
  ): Promise<SendMessageResult> {
    const jid = createWhatsAppJid(phoneNumber);

    logger.debug('Sending image', {
      to: phoneNumber,
      captionLength: caption?.length || 0,
      mimetype,
    });

    try {
      const response = await this.client.post(
        `/message/sendMedia/${this.instanceName}`,
        {
          number: jid,
          mediatype: 'image',
          mimetype: mimetype,
          caption: caption || '',
          media: imageBase64,
        }
      );

      logger.info('Image sent successfully', {
        to: phoneNumber,
        messageId: response.data?.key?.id,
      });

      return {
        success: true,
        messageId: response.data?.key?.id,
      };
    } catch (error: any) {
      logger.error('Error sending image', {
        to: phoneNumber,
        error: error.message,
        response: error.response?.data,
      });

      return {
        success: false,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Mark messages as read
   */
  async markAsRead(phoneNumber: string, messageIds: string[]): Promise<void> {
    const jid = createWhatsAppJid(phoneNumber);

    try {
      await this.client.post(`/chat/markMessageAsRead/${this.instanceName}`, {
        readMessages: messageIds.map((id) => ({
          remoteJid: jid,
          id,
        })),
      });
    } catch (error: any) {
      logger.debug('Error marking messages as read', {
        error: error.message,
      });
    }
  }

  /**
   * Download media (audio, image, etc) from WhatsApp via Evolution API
   * @param messageId - The message ID containing the media
   * @param phoneNumber - The phone number (remoteJid without @s.whatsapp.net)
   */
  async downloadMedia(
    messageId: string,
    phoneNumber: string
  ): Promise<{ base64: string; mimetype: string } | null> {
    const jid = createWhatsAppJid(phoneNumber);

    logger.info('Downloading media', { messageId, phoneNumber });

    try {
      const response = await this.client.post(
        `/chat/getBase64FromMediaMessage/${this.instanceName}`,
        {
          message: {
            key: {
              remoteJid: jid,
              id: messageId,
            },
          },
          convertToMp4: false,
        }
      );

      const base64 = response.data?.base64;
      const mimetype = response.data?.mimetype;

      if (!base64) {
        logger.warn('No base64 data in response', { messageId });
        return null;
      }

      logger.info('Media downloaded successfully', {
        messageId,
        mimetype,
        dataLength: base64.length,
      });

      return { base64, mimetype: mimetype || 'audio/ogg' };
    } catch (error: any) {
      logger.error('Error downloading media', {
        messageId,
        error: error.message,
        response: error.response?.data,
      });
      return null;
    }
  }
}

// Singleton instance
let serviceInstance: EvolutionService | null = null;

export function getEvolutionService(): EvolutionService {
  if (!serviceInstance) {
    serviceInstance = new EvolutionService();
  }
  return serviceInstance;
}
