
import { getSchedulingService } from '../src/modules/scheduling/scheduling.service.js';
import { getLeadService } from '../src/modules/lead/lead.service.js';

async function checkSchedule(phone: string) {
    try {
        const leadService = getLeadService();
        const schedulingService = getSchedulingService();

        console.log(`\nChecking schedules for phone: ${phone}`);
        const lead = await leadService.getByPhone(phone);

        if (!lead) {
            console.log('Lead not found.');
            return;
        }

        console.log(`Lead found: ${lead.name} (${lead.id})`);
        console.log(`Company: ${lead.company}`);
        console.log(`Interest: ${lead.interest}`);
        console.log(`Interaction Summary: ${lead.conversation_summary}`);

        const meetings = await schedulingService.getLeadMeetings(lead.id);

        if (meetings.length === 0) {
            console.log('No meetings found.');
        } else {
            console.log(`Found ${meetings.length} meetings:`);
            meetings.forEach(m => {
                console.log(`- [${m.status}] ${m.scheduled_date} at ${m.start_time}`);
            });
        }
    } catch (error) {
        console.error('Error checking schedule:', error);
    }
}

const args = process.argv.slice(2);
if (args.length >= 1) {
    checkSchedule(args[0]);
} else {
    console.log('Usage: tsx scripts/check-schedule.ts <phone>');
}
