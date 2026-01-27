import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

async function testGemini() {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-pro';

    console.log(`Testing model: ${model}`);
    console.log(`API Key: ${apiKey?.substring(0, 10)}...`);

    try {
        const genai = new GoogleGenAI({ apiKey: apiKey! });

        const response = await genai.models.generateContent({
            model: model,
            contents: [{ role: 'user', parts: [{ text: 'Responda apenas com "OK"' }] }],
            config: {
                maxOutputTokens: 10,
                temperature: 0.1,
            },
        });

        const text = response.text;
        console.log(`\n✅ Resposta do modelo: "${text}"`);
        console.log('\nModelo funcionando corretamente!');
        process.exit(0);
    } catch (error: any) {
        console.error(`\n❌ Erro: ${error.message || error}`);
        process.exit(1);
    }
}

testGemini();
