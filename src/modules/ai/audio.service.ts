import { openai } from '../../config/openai.js';
import { createLogger } from '../../shared/utils/logger.js';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';

const logger = createLogger('audio-service');

export interface TranscriptionResult {
    success: boolean;
    text: string;
    error?: string;
}

export class AudioService {
    /**
     * Transcribe audio to text using OpenAI Whisper
     * @param audioBase64 - Base64 encoded audio data
     * @param mimeType - MIME type of the audio (e.g., 'audio/ogg', 'audio/mpeg')
     */
    async transcribeAudio(audioBase64: string, mimeType: string): Promise<TranscriptionResult> {
        logger.info('Starting audio transcription (OpenAI)', { mimeType, dataLength: audioBase64.length });

        let tempFilePath: string | null = null;

        try {
            // Convert base64 to buffer
            const buffer = Buffer.from(audioBase64, 'base64');

            // Determine extension from mime
            const ext = mimeType.split('/')[1]?.split(';')[0] || 'ogg';
            const fileName = `${uuidv4()}.${ext}`;
            tempFilePath = path.join(os.tmpdir(), fileName);

            // Write to temp file
            await fs.promises.writeFile(tempFilePath, buffer);

            // Transcribe using OpenAI Whisper
            const response = await openai.audio.transcriptions.create({
                file: fs.createReadStream(tempFilePath),
                model: 'whisper-1',
                language: 'pt', // Force Portuguese as requested
            });

            const transcribedText = response.text.trim();

            if (!transcribedText) {
                logger.warn('Empty transcription result');
                return {
                    success: false,
                    text: '',
                    error: 'Empty transcription',
                };
            }

            logger.info('Audio transcribed successfully', {
                textLength: transcribedText.length,
                preview: transcribedText.substring(0, 50),
            });

            return {
                success: true,
                text: transcribedText,
            };
        } catch (error: any) {
            logger.error('Error transcribing audio', {
                error: error.message,
                mimeType,
            });

            return {
                success: false,
                text: '',
                error: error.message,
            };
        } finally {
            // Cleanup temp file
            if (tempFilePath) {
                try {
                    await fs.promises.unlink(tempFilePath);
                } catch (e) {
                    logger.error('Error deleting temp file', { tempFilePath, error: e });
                }
            }
        }
    }
}

// Singleton instance
let serviceInstance: AudioService | null = null;

export function getAudioService(): AudioService {
    if (!serviceInstance) {
        serviceInstance = new AudioService();
    }
    return serviceInstance;
}
