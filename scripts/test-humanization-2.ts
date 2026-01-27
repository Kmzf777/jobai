
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5521988889999';
const NAME = 'Bia';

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
    console.log('Starting Humanization Test 2: Informal Lead');

    // 1. Já chega falando tudo
    await sendMessage('Opa, sou a Bia da Agência Flash. Queria saber como funciona');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Bot identifica Bia e Agência, e pergunta dor/interesse, num tom descontraído.

    // 2. Responde dor
    await sendMessage('Demoramos muito pra atender os leads');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    console.log('Humanization Test 2 finished.');
}

runScenario();
