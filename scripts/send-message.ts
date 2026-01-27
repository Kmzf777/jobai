
import axios from 'axios';

const WEBHOOK_URL = 'http://localhost:6969/webhook/message';

interface SendMessageParams {
    phone: string;
    name: string;
    message: string;
}

async function sendMessage({ phone, name, message }: SendMessageParams) {
    try {
        const payload = {
            event: 'messages.upsert',
            instance: 'agentvistra',
            data: {
                key: {
                    remoteJid: `${phone}@s.whatsapp.net`,
                    fromMe: false,
                    id: `test_${Date.now()}`
                },
                pushName: name,
                message: {
                    conversation: message
                },
                messageTimestamp: Math.floor(Date.now() / 1000)
            }
        };

        console.log(`\n[User: ${name}] Sending: "${message}"`);
        await axios.post(WEBHOOK_URL, payload);
        console.log('[System] Message sent to webhook');
    } catch (error: any) {
        console.error('[Error] Failed to send message:', error.message);
    }
}

// Simple CLI args parsing
const args = process.argv.slice(2);
if (args.length >= 3) {
    const [phone, name, ...msgParts] = args;
    sendMessage({ phone, name, message: msgParts.join(' ') });
} else {
    console.log('Usage: tsx scripts/send-message.ts <phone> <name> <message>');
}
