
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5541999997777'; // Novo numero para teste limpo
const NAME = 'Roberto';

const DELAY_BETWEEN_MSGS = 12000;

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
    console.log('Starting Scheduling Flow Test');

    // 1. Lead interessado direto
    await sendMessage('Oi, sou o Roberto da Consultoria Top. Quero saber como voces agendam reuniões, perco muito tempo com isso.');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Bot explica e já propõe ou pergunta.
    // O lead vai aceitar imediatamente.

    // 2. Aceite
    await sendMessage('Gostei. Vamos marcar. Qual horário tem pra amanhã?');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Bot deve oferecer horários (NÃO deve ficar vendendo benefícios de novo).

    // 3. Escolha
    await sendMessage('Pode ser as 16h amanhã então.');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // Esperado: Mensagem FINAL PADRONIZADA com Google Meet.

    console.log('Scheduling Flow Test finished.');
}

runScenario();
