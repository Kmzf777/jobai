
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';
const PHONE = '5534996652412';
const DELAY = 12000;

async function send(msg: string) {
    try {
        await axios.post(WEBHOOK_URL, {
            event: 'messages.upsert', instance: 'agentvistra',
            data: {
                key: { remoteJid: `${PHONE}@s.whatsapp.net`, fromMe: false },
                pushName: 'Beto', message: { conversation: msg }, messageTimestamp: Date.now() / 1000
            }
        });
        console.log(`[User] Sent: "${msg}"`);
    } catch (e) { console.error(e); }
}

async function run() {
    console.log('--- TESTE 2: Consultoria (Sem Link) ---');

    // 1. Oi
    await send('Bom dia');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: pergunta nome (se nao pegar pushname) ou o que vende

    // 2. Vende Consultoria
    await send('Sou consultor financeiro, BetoConsultoria. Tenho instagram.');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: Pede link?

    // 3. Ignora e fala da dor
    await send('Meu problema é que perco muito tempo agendando reunião');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: Deve aceitar e seguir pra qualificação/solução. Nao deve insistir no link.

    console.log('--- FIM TESTE 2 ---');
}
run();
