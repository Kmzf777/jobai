/**
 * Evolution API Webhook Types
 * These types represent the payloads sent by Evolution API
 */

export interface EvolutionWebhookPayload {
  event: string;
  instance: string;
  data: EvolutionMessageData;
}

export interface EvolutionMessageData {
  key: {
    remoteJid: string;
    fromMe: boolean;
    id: string;
  };
  pushName?: string;
  message?: {
    conversation?: string;
    extendedTextMessage?: {
      text: string;
    };
    imageMessage?: {
      caption?: string;
    };
    videoMessage?: {
      caption?: string;
    };
    documentMessage?: {
      caption?: string;
      mimetype?: string;
      fileName?: string;
    };
    audioMessage?: {
      url?: string;
      mimetype?: string;
      base64?: string;
      seconds?: number;
      mediaKey?: string;
    };
  };
  messageType?: string;
  messageTimestamp?: number;
  owner?: string;
  source?: string;
}

/**
 * Supported webhook events
 */
export enum WebhookEvent {
  MESSAGES_UPSERT = 'messages.upsert',
  MESSAGES_UPDATE = 'messages.update',
  MESSAGES_DELETE = 'messages.delete',
  CONNECTION_UPDATE = 'connection.update',
  QRCODE_UPDATED = 'qrcode.updated',
}

/**
 * Processed message structure (normalized from Evolution payload)
 */
export interface ProcessedMessage {
  messageId: string;
  phoneNumber: string;
  pushName?: string;
  content: string;
  timestamp: number;
  isFromMe: boolean;
}

/**
 * Extract text content from Evolution message data
 */
export function extractMessageContent(data: EvolutionMessageData): string | null {
  const message = data.message;

  if (!message) {
    return null;
  }

  // Direct text message
  if (message.conversation) {
    return message.conversation;
  }

  // Extended text message (e.g., with links or formatting)
  if (message.extendedTextMessage?.text) {
    return message.extendedTextMessage.text;
  }

  // Image with caption - use caption as text
  if (message.imageMessage?.caption) {
    return message.imageMessage.caption;
  }

  // Image without caption - return marker for unsupported content
  if (message.imageMessage) {
    return '[image]';
  }

  // Video with caption - use caption as text
  if (message.videoMessage?.caption) {
    return message.videoMessage.caption;
  }

  // Video without caption - return marker for unsupported content
  if (message.videoMessage) {
    return '[video]';
  }

  // Document with caption - use caption as text
  if (message.documentMessage?.caption) {
    return message.documentMessage.caption;
  }

  // Document without caption - check if PDF
  if (message.documentMessage) {
    const mimetype = message.documentMessage.mimetype || '';
    if (mimetype === 'application/pdf' || message.documentMessage.fileName?.toLowerCase().endsWith('.pdf')) {
      return '[pdf]';
    }
    return '[document]';
  }

  // Audio messages - return placeholder (audio is supported)
  if (message.audioMessage) {
    return '[audio]';
  }

  // Any other message type - return unsupported marker
  return '[unsupported]';
}

/**
 * Process raw Evolution webhook payload into a normalized message
 */
export function processWebhookPayload(
  payload: EvolutionWebhookPayload
): ProcessedMessage | null {
  // Only process message upsert events
  if (payload.event !== WebhookEvent.MESSAGES_UPSERT) {
    return null;
  }

  const { data } = payload;

  // Ignore messages from the bot itself (handled separately for takeover)
  // if (data.key.fromMe) {
  //   return null;
  // }

  // Extract message content
  const content = extractMessageContent(data);

  if (!content) {
    return null;
  }

  // Extract phone number from remoteJid
  const phoneNumber = data.key.remoteJid.split('@')[0];

  return {
    messageId: data.key.id,
    phoneNumber,
    pushName: data.pushName,
    content,
    timestamp: data.messageTimestamp || Date.now(),
    isFromMe: data.key.fromMe,
  };
}
