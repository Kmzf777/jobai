import OpenAI from 'openai';
import { env } from './environment.js';

let openaiInstance: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
    if (!openaiInstance) {
        openaiInstance = new OpenAI({
            apiKey: env.OPENAI_API_KEY,
        });
    }
    return openaiInstance;
}

export const openai = getOpenAIClient();
export const OPENAI_MODEL = env.OPENAI_MODEL;
