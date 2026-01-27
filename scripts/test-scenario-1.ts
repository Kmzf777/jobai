
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5511999887766';
const NAME = 'Joao Teste';

const DELAY_BETWEEN_MSGS = 8000; // 8 segundos para dar tempo do bot responder e buffer limpar (2s buffer + processamento)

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
    console.log('Starting Scenario 1: Happy Path');

    // 1. Saudação
    await sendMessage('Oi, gostaria de saber mais');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 2. Nome/Empresa (assumindo que bot perguntou)
    await sendMessage('Sou o Joao da TechSolutions. Vi o anuncio no instagram');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 3. Dor (assumindo que bot perguntou da dor)
    await sendMessage('A gente perde muito tempo respondendo cliente no zap manualmente');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 4. Organização (assumindo que bot perguntou)
    await sendMessage('Tudo em planilha do excel, uma bagunca');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 5. Tempo (assumindo que bot perguntou)
    await sendMessage('Ah umas 4 horas por dia facil');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 6. Objetivo (assumindo que bot perguntou)
    await sendMessage('Queria automatizar pra minha equipe focar em vender mais');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 7. Agendamento (assumindo que bot propôs)
    await sendMessage('Pode ser amanha as 10h');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    console.log('Scenario 1 finished. Check server logs for responses.');
}

runScenario();
