import { gemini, GEMINI_MODEL } from '../../config/gemini.js';
import { buildPrompt, PromptBuilderParams } from './prompt-builder.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('gemini-service');

export interface GenerateResponseParams extends PromptBuilderParams { }


export interface GenerateResponseResult {
  response: string;
  tokensUsed?: number;
}

export interface LeadExtractionResult {
  name: string | null;
  company: string | null;
  interest: string | null;
  schedulingIntent: {
    hasIntent: boolean;
    date: string | null;
    time: string | null;
  } | null;
}

export class GeminiService {
  /**
   * Generate a response using Gemini
   */
  async generateResponse(params: GenerateResponseParams): Promise<GenerateResponseResult> {
    const { systemPrompt, conversationHistory, userMessage } = buildPrompt(params);

    logger.debug('Generating response', {
      leadId: params.context.lead.id,
      historyLength: conversationHistory.length,
      messageLength: userMessage.length,
    });

    try {
      const response = await gemini.models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          ...conversationHistory,
          {
            role: 'user',
            parts: [{ text: userMessage }],
          },
        ],
        config: {
          systemInstruction: systemPrompt,
          maxOutputTokens: 1500,
          temperature: 0.7,
          topP: 0.9,
          topK: 40,
        },
      });

      // Debug: log raw response structure
      logger.debug('Raw Gemini response', {
        hasResponse: !!response,
        hasText: !!response?.text,
        hasCandidates: !!response?.candidates,
        candidatesLength: response?.candidates?.length,
      });

      // Try multiple ways to get the response text
      let responseText = response.text;

      // Fallback: try to get from candidates if text is undefined
      if (!responseText && response.candidates && response.candidates.length > 0) {
        const candidate = response.candidates[0];
        if (candidate.content?.parts && candidate.content.parts.length > 0) {
          responseText = candidate.content.parts[0].text || '';
        }
      }

      logger.debug('Extracted response text', {
        responseText: responseText?.substring(0, 100),
        length: responseText?.length,
      });

      if (!responseText) {
        logger.warn('Empty response from Gemini', {
          rawResponse: JSON.stringify(response).substring(0, 500),
        });
        throw new Error('Empty response from Gemini');
      }

      // Clean up the response
      const cleanedResponse = this.cleanResponse(responseText);

      logger.info('Generated response', {
        leadId: params.context.lead.id,
        responseLength: cleanedResponse.length,
      });

      return {
        response: cleanedResponse,
        tokensUsed: response.usageMetadata?.totalTokenCount,
      };
    } catch (error) {
      logger.error('Error generating response', {
        leadId: params.context.lead.id,
        error,
      });
      throw error;
    }
  }

  /**
   * Clean up the response text
   * Removes markdown formatting and excess whitespace
   */
  private cleanResponse(text: string): string {
    let cleaned = text;

    // Remove markdown bold/italic
    cleaned = cleaned.replace(/\*\*(.+?)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*(.+?)\*/g, '$1');
    cleaned = cleaned.replace(/__(.+?)__/g, '$1');
    cleaned = cleaned.replace(/_(.+?)_/g, '$1');

    // Remove markdown headers
    cleaned = cleaned.replace(/^#+\s*/gm, '');

    // Remove markdown links, keep text
    cleaned = cleaned.replace(/\[(.+?)\]\(.+?\)/g, '$1');

    // Remove code blocks
    cleaned = cleaned.replace(/```[\s\S]*?```/g, '');
    cleaned = cleaned.replace(/`(.+?)`/g, '$1');

    // Normalize whitespace
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
    cleaned = cleaned.trim();

    return cleaned;
  }


  /**
   * Extract lead data and scheduling intent from conversation history
   */
  async extractLeadData(
    history: { role: string; parts: { text: string }[] }[],
    currentDateStr: string // "DD/MM/YYYY (WeekDay)"
  ): Promise<LeadExtractionResult> {
    const prompt = `
    Analise o histórico da conversa abaixo e extraia as informações do lead no formato JSON.
    Contexto temporal: Hoje é ${currentDateStr}.
    
    Instruções:
    1. Extraia o nome e empresa do lead se ele tiver fornecido.
    2. Resuma o interesse ou dor principal dele.
    3. Identifique se há uma intenção CLARA de agendamento na ÚLTIMA mensagem do usuário ou contexto recente.
    4. Para datas relativas (amanhã, sexta-feira, semana que vem), calcule a data exata no formato DD/MM/YYYY baseando-se na data de hoje.
    5. Se não houver intenção de agendamento, retorne schedulingIntent como null.
    
    Formato JSON esperado:
    {
      "name": "Nome (ou null)",
      "company": "Empresa (ou null)",
      "interest": "Resumo do interesse/dor (ou null)",
      "schedulingIntent": {
        "hasIntent": boolean,
        "date": "DD/MM/YYYY" (ou null),
        "time": "HH:MM" (ou null)
      } | null
    }
    
    Histórico:
    ${history.map(m => `${m.role}: ${m.parts[0].text}`).join('\n')}
    `;

    try {
      const result = await gemini.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1, // Low temperature for extraction precision
        },
      });

      const text = result.text || '{}';
      const data = JSON.parse(text) as LeadExtractionResult;

      logger.info('Lead data extraction', { data });
      return data;

    } catch (error) {
      logger.error('Error extracting lead data', { error });
      return {
        name: null,
        company: null,
        interest: null,
        schedulingIntent: null
      };
    }
  }

  /**
   * Extract potential scheduling intent from a message
   * @deprecated Use extractLeadData instead
   */
  detectSchedulingIntent(message: string): {
    hasIntent: boolean;
    possibleDate?: string;
    possibleTime?: string;
  } {
    // ... implementation preserved for compatibility if needed, but deprecated ...
    const lowerMessage = message.toLowerCase();
    // ... (rest of the code) ...
    // Keywords that suggest scheduling intent
    const scheduleKeywords = [
      'agendar',
      'marcar',
      'reuniao',
      'horario',
      'disponivel',
      'amanha',
      'hoje',
      'segunda',
      'terca',
      'quarta',
      'quinta',
      'sexta',
    ];

    const hasIntent = scheduleKeywords.some((kw) => lowerMessage.includes(kw));

    // Try to extract time patterns (HH:MM, H:MM, HHh, HH)
    // Supports: "14:00", "14h", "14", "as 14", "das 14", "esse das 21"
    const timeMatch = message.match(/(?:as|ás|das?|às?|horario|h)?\s*(\d{1,2})(?:[:h\s](\d{2}))?(?:\s*(?:h|hrs?|horas?))?(?![0-9\/])/i);
    let possibleTime: string | undefined;

    if (timeMatch) {
      const hours = parseInt(timeMatch[1]);
      const minutes = timeMatch[2] || '00';

      // Basic validation for hours
      if (hours >= 0 && hours <= 23) {
        possibleTime = `${String(hours).padStart(2, '0')}:${minutes}`;
      }
    }

    // Try to extract date patterns (DD/MM or DD/MM/YYYY)
    const dateMatch = message.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
    let possibleDate: string | undefined;
    if (dateMatch) {
      const day = dateMatch[1].padStart(2, '0');
      const month = dateMatch[2].padStart(2, '0');
      const year = dateMatch[3] || new Date().getFullYear().toString();
      const fullYear = year.length === 2 ? `20${year}` : year;
      possibleDate = `${day}/${month}/${fullYear}`;
    }

    return {
      hasIntent,
      possibleDate,
      possibleTime,
    };
  }
}

// Singleton instance
let serviceInstance: GeminiService | null = null;

export function getGeminiService(): GeminiService {
  if (!serviceInstance) {
    serviceInstance = new GeminiService();
  }
  return serviceInstance;
}
