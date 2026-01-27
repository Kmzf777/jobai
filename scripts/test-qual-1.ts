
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
                pushName: 'Ana', message: { conversation: msg }, messageTimestamp: Date.now() / 1000
            }
        });
        console.log(`[User] Sent: "${msg}"`);
    } catch (e) { console.error(e); }
}

async function run() {
    console.log('--- TESTE 1: Sapatos (Com Link) ---');

    // 1. Oi
    await send('Ola, gostaria de saber mais');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: Oi Ana... o que vc vende?

    // 2. Vende Sapatos
    await send('Tenho um e-commerce de calçados femininos, a AnaShoes');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: Que massa... tem site? manda link?

    // 3. Manda Link
    await send('Claro, é www.anashoes.com.br');
    await new Promise(r => setTimeout(r, DELAY));

    // Bot: Elogia... e qual a dor?

    console.log('--- FIM TESTE 1 ---');
}
run();
