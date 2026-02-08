import { EventEmitter } from 'events';
import { env } from '../../config/environment.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('buffer-service');

export interface BufferItem {
  type: 'text' | 'audio' | 'image';
  content: string; // text content or empty for media-only
  media?: {
    data: string; // Base64
    mimetype: string;
  };
  messageId?: string;
}

interface BufferEntry {
  items: BufferItem[];
  timer: NodeJS.Timeout | null;
  pushName?: string;
  isFirstMessage: boolean;
}

export interface BufferedMessage {
  phoneNumber: string;
  items: BufferItem[];
  pushName?: string;
}

/**
 * MessageBufferService implements a debounce mechanism for incoming messages.
 * It accumulates messages from the same user and waits for a period of inactivity
 * before processing them together. This prevents rapid-fire messages from
 * triggering multiple AI responses.
 */
// Additional delay for non-first messages (5 seconds)
const ADDITIONAL_BUFFER_MS = 5000;

export class MessageBufferService extends EventEmitter {
  private buffer: Map<string, BufferEntry> = new Map();
  private readonly debounceMs: number;
  // Track phone numbers that have already sent messages in this session
  private knownNumbers: Set<string> = new Set();

  constructor(debounceMs: number = env.MESSAGE_BUFFER_MS) {
    super();
    this.debounceMs = debounceMs;
    logger.info(`Buffer service initialized with ${debounceMs}ms base debounce, +${ADDITIONAL_BUFFER_MS}ms for returning contacts`);
  }

  /**
   * Add a message to the buffer for a specific phone number.
   * If there are existing messages, they will be accumulated.
   * The timer resets with each new message.
   * @param isFirstMessage - Optional flag to indicate if this is the first message from this number (from DB check)
   */
  addMessage(phoneNumber: string, item: BufferItem, pushName?: string, isFirstMessage?: boolean): void {
    const existingEntry = this.buffer.get(phoneNumber);

    // Determine if this is truly a first message
    // First message = not in knownNumbers AND (isFirstMessage is true or undefined means we check knownNumbers)
    const isFirstFromNumber = isFirstMessage !== undefined ? isFirstMessage : !this.knownNumbers.has(phoneNumber);

    if (existingEntry) {
      // Clear existing timer
      if (existingEntry.timer) {
        clearTimeout(existingEntry.timer);
      }

      // Add message to existing entry
      existingEntry.items.push(item);
      existingEntry.pushName = pushName || existingEntry.pushName;

      logger.debug(`Added message to buffer for ${phoneNumber}`, {
        messageCount: existingEntry.items.length,
        type: item.type
      });
    } else {
      // Create new entry
      this.buffer.set(phoneNumber, {
        items: [item],
        timer: null,
        pushName,
        isFirstMessage: isFirstFromNumber,
      });

      logger.debug(`Created new buffer entry for ${phoneNumber}`, {
        isFirstMessage: isFirstFromNumber,
        type: item.type
      });
    }

    // Mark this number as known for future messages in this session
    this.knownNumbers.add(phoneNumber);

    // Calculate debounce time: base time + additional 5s if NOT first message
    const entry = this.buffer.get(phoneNumber)!;
    const actualDebounceMs = entry.isFirstMessage ? this.debounceMs : this.debounceMs + ADDITIONAL_BUFFER_MS;

    logger.debug(`Setting debounce timer for ${phoneNumber}`, {
      baseDebounce: this.debounceMs,
      actualDebounce: actualDebounceMs,
      isFirstMessage: entry.isFirstMessage,
    });

    // Set new timer
    entry.timer = setTimeout(() => this.flush(phoneNumber), actualDebounceMs);
  }

  /**
   * Flush the buffer for a specific phone number.
   * Consolidates all messages and emits them for processing.
   */
  private flush(phoneNumber: string): void {
    const entry = this.buffer.get(phoneNumber);

    if (!entry) {
      logger.warn(`Attempted to flush non-existent buffer for ${phoneNumber}`);
      return;
    }

    logger.info(`Flushing buffer for ${phoneNumber}`, {
      messageCount: entry.items.length,
    });

    // Clean up
    if (entry.timer) {
      clearTimeout(entry.timer);
    }
    this.buffer.delete(phoneNumber);

    // Emit event for processing
    const bufferedMessage: BufferedMessage = {
      phoneNumber,
      items: entry.items,
      pushName: entry.pushName,
    };

    this.emit('messages-ready', bufferedMessage);
  }

  /**
   * Force flush all pending buffers.
   * Useful for graceful shutdown.
   */
  flushAll(): void {
    logger.info(`Force flushing all buffers (${this.buffer.size} entries)`);

    for (const phoneNumber of this.buffer.keys()) {
      this.flush(phoneNumber);
    }
  }

  /**
   * Cancel pending messages for a phone number.
   * Useful if we need to abort processing.
   */
  cancel(phoneNumber: string): void {
    const entry = this.buffer.get(phoneNumber);

    if (entry) {
      if (entry.timer) {
        clearTimeout(entry.timer);
      }
      this.buffer.delete(phoneNumber);
      logger.info(`Cancelled buffer for ${phoneNumber}`);
    }
  }

  /**
   * Get the current buffer size.
   */
  getBufferSize(): number {
    return this.buffer.size;
  }

  /**
   * Check if a phone number has pending messages.
   */
  hasPendingMessages(phoneNumber: string): boolean {
    return this.buffer.has(phoneNumber);
  }
}

// Singleton instance
let bufferServiceInstance: MessageBufferService | null = null;

export function getBufferService(): MessageBufferService {
  if (!bufferServiceInstance) {
    bufferServiceInstance = new MessageBufferService();
  }
  return bufferServiceInstance;
}
