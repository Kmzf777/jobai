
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
                pushName: 'Carla', message: { conversation: msg }, messageTimestamp: Date.now() / 1000
            }
        });
        console.log(`[User] Sent: "${msg}"`);
    } catch (e) { console.error(e); }
}

async function run() {
    console.log('--- TESTE 3: Software (Sem Site) ---');

    // 1. Oi
    await send('Oi, tudo bem?');
    await new Promise(r => setTimeout(r, DELAY));

    // 2. O que vende?
    await send('Vendo software de gestão, sou freelancer. Não tenho site ainda.');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: Entendi... qual a dor? (Nao deve pedir link pois disse que nao tem)

    console.log('--- FIM TESTE 3 ---');
}
run();
