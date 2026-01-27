
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5531977779999';
const NAME = ''; // Desconhecido

const DELAY_BETWEEN_MSGS = 12000; // 12s para garantir (buffer 2s)

async function sendMessage(msg: string) {
    try {
        await axios.post(WEBHOOK_URL, {
            event: 'messages.upsert',
            instance: 'agentvistra',
            data: {
                key: { remoteJid: `${PHONE}@s.whatsapp.net`, fromMe: false, id: `test_${Date.now()}` },
                pushName: NAME,
                message: { conversation: msg },
                messageTimestamp: Math.floor(Date.now() / 1000)
            }
        });
        console.log(`[User] Sent: "${msg}"`);
    } catch (e) {
        console.error(e);
    }
}

async function runScenario() {
    console.log('Starting Humanization Test 3: Confused Lead');

    // 1. Mensagem suspeita
    await sendMessage('Quem é?');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Identificação amigável "Sou a Julia..."

    // 2. Lead ranzinza
    await sendMessage('Como conseguiu meu numero?');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Resposta educada (ex: "Você se cadastrou..." ou desconversa suave) e volta pro fluxo.

    // 3. Lead dá uma chance
    await sendMessage('Ta bom. Sou o Marcos da Padaria Pão Quente.');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    console.log('Humanization Test 3 finished.');
}

runScenario();
