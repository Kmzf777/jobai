
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5511977665544';
const NAME = 'Pedro Autonomo';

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
    console.log('Starting Scenario 3: Deep Qualification');

    // 1. Saudação
    await sendMessage('Ola');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 2. Nome
    await sendMessage('Meu nome e Pedro');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 3. Empresa (bot deve perguntar site/insta)
    await sendMessage('Sou autonomo, nao tenho site ainda');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 4. Dor (Lead vago)
    await sendMessage('Cara ta tudo meio baguncado aqui');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 5. Bot deve dar exemplos. Lead concorda.
    await sendMessage('Isso, muita planilha e zap misturado');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 6. Tempo
    await sendMessage('Nao sei dizer o tempo exato');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 7. Objetivo
    await sendMessage('So queria ter mais paz e organizacao');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    // 8. Agendamento
    await sendMessage('Pode ser sexta feira as 14h');
    await new Promise(r => setTimeout(r, DELAY_BETWEEN_MSGS));

    console.log('Scenario 3 finished.');
}

runScenario();
