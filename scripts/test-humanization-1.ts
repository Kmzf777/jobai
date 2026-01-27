
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
// Número novo, garantindo que não tenha histórico
const PHONE = '5511912349999';
const NAME = ''; // PushName vazio ou genérico

const DELAY_BETWEEN_MSGS = 10000;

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
    console.log('Starting Humanization Test 1: Unknown Lead');

    // 1. Saudação seca
    await sendMessage('Oi');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Bot pergunta nome

    // 2. Responde Nome
    await sendMessage('Sou o Carlos');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Bot pergunta empresa

    // 3. Responde Empresa
    await sendMessage('Tenho uma imobiliaria, a CasaNova');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    console.log('Humanization Test 1 finished.');
}

runScenario();
