import { GoogleGenAI } from '@google/genai';
import { env } from './environment.js';

let geminiInstance: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  if (!geminiInstance) {
    geminiInstance = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return geminiInstance;
}

export const gemini = getGeminiClient();
export const GEMINI_MODEL = env.GEMINI_MODEL;
