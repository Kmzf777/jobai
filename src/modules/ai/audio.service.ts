import { gemini, GEMINI_MODEL } from '../../config/gemini.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('audio-service');

export interface TranscriptionResult {
    success: boolean;
    text: string;
    error?: string;
}

export class AudioService {
    /**
     * Transcribe audio to text using Gemini API
     * @param audioBase64 - Base64 encoded audio data
     * @param mimeType - MIME type of the audio (e.g., 'audio/ogg', 'audio/mpeg')
     */
    async transcribeAudio(audioBase64: string, mimeType: string): Promise<TranscriptionResult> {
        logger.info('Starting audio transcription', { mimeType, dataLength: audioBase64.length });

        try {
            const result = await gemini.models.generateContent({
                model: GEMINI_MODEL,
                contents: [
                    {
                        role: 'user',
                        parts: [
                            {
                                inlineData: {
                                    mimeType: mimeType,
                                    data: audioBase64,
                                },
                            },
                            {
                                text: 'Transcreva este áudio para texto em português. Retorne APENAS o texto transcrito, sem explicações ou formatação adicional.',
                            },
                        ],
                    },
                ],
                config: {
                    temperature: 0.1, // Low temperature for accurate transcription
                    maxOutputTokens: 1000,
                },
            });

            const transcribedText = result.text?.trim() || '';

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
