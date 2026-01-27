
import { createClient } from '@supabase/supabase-js';
import { env } from '../src/config/environment.js';

// Setup Supabase (mocking env loading if needed, but assuming tsx handles .env)
const supabaseUrl = process.env.SUPABASE_URL || env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing SUPABASE_URL or SUPABASE_KEY');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const TARGET_PHONE = '5534996652412';

async function resetLead() {
    console.log(`[RESET] Apagando dados do lead ${TARGET_PHONE}...`);

    // 1. Find Lead ID
    const { data: lead, error: findError } = await supabase
        .from('leads')
        .select('id')
        .eq('phone_number', TARGET_PHONE)
        .single();

    if (findError && findError.code !== 'PGRST116') {
        console.error('Error finding lead', findError);
        return;
    }

    if (!lead) {
        console.log('[RESET] Lead nao encontrado. Nada a apagar.');
        return;
    }

    // 2. Delete Conversations (Cascade usually handles this, but good to be explicit/safe)
    const { error: convError } = await supabase
        .from('conversations')
        .delete()
        .eq('lead_id', lead.id);

    if (convError) console.error('Error deleting conversations', convError);

    // 3. Delete Meetings
    const { error: meetError } = await supabase
        .from('meetings')
        .delete()
        .eq('lead_id', lead.id);

    if (meetError) console.error('Error deleting meetings', meetError);

    // 4. Delete Lead
    const { error: deleteError } = await supabase
        .from('leads')
        .delete()
        .eq('id', lead.id);

    if (deleteError) {
        console.error('Error deleting lead', deleteError);
    } else {
        console.log('[RESET] Lead apagado com sucesso!');
    }
}

resetLead();
