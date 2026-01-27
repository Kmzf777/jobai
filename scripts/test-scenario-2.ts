
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5511988776655'; // Outro número
const NAME = 'Maria Concorrente';

const DELAY_BETWEEN_MSGS = 8000;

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
        console.log(`[User: ${NAME}] Sent: "${msg}"`);
    } catch (e) {
        console.error(e);
    }
}

async function runScenario() {
    console.log('Starting Scenario 2: Schedule Conflict');

    // 1. Saudação
    await sendMessage('Ola, quero marcar uma reuniao');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 2. Intent direta de horário conflitante
    // Assumindo que o bot perguntou ou já inferiu
    await sendMessage('Quero agendar para amanha as 10h');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    console.log('Scenario 2 finished. Check if bot suggested alternatives.');
}

runScenario();
