import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('pdf-service');

export interface PdfExtractionResult {
    success: boolean;
    text: string;
    pageCount?: number;
    error?: string;
}

export class PdfService {
    /**
     * Extract text from a PDF file
     * @param base64Data - Base64 encoded PDF data
     */
    async extractText(base64Data: string): Promise<PdfExtractionResult> {
        logger.info('Starting PDF text extraction', { dataLength: base64Data.length });

        try {
            // Dynamic import for CommonJS module compatibility
            const pdfParseModule = await import('pdf-parse');
            // @ts-ignore - pdf-parse types are incomplete
            const pdfParse = pdfParseModule.default || pdfParseModule;

            // Convert base64 to buffer
            const buffer = Buffer.from(base64Data, 'base64');

            // Parse PDF
            const data = await pdfParse(buffer);

            const extractedText = data.text?.trim();

            if (!extractedText) {
                logger.warn('PDF parsed but no text found');
                return {
                    success: false,
                    text: '',
                    error: 'PDF não contém texto legível',
                };
            }

            // Limit text to avoid token overflow (max ~4000 chars)
            const maxChars = 4000;
            const truncatedText = extractedText.length > maxChars
                ? extractedText.substring(0, maxChars) + '... [texto truncado]'
                : extractedText;

            logger.info('PDF text extracted successfully', {
                pageCount: data.numpages,
                originalLength: extractedText.length,
                truncatedLength: truncatedText.length,
            });

            return {
                success: true,
                text: truncatedText,
                pageCount: data.numpages,
            };
        } catch (error: any) {
            logger.error('Error extracting PDF text', { error: error.message });

            return {
                success: false,
                text: '',
                error: error.message,
            };
        }
    }
}

// Singleton instance
let serviceInstance: PdfService | null = null;

export function getPdfService(): PdfService {
    if (!serviceInstance) {
        serviceInstance = new PdfService();
    }
    return serviceInstance;
}
