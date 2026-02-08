import { env } from '../../config/environment.js';
import { getLeadRepository, LeadRepository } from '../lead/lead.repository.js';
import { getConversationService, ConversationService } from '../conversation/conversation.service.js';
import { getEvolutionService, EvolutionService } from '../whatsapp/evolution.service.js';
import { getAIService, OpenAIService } from '../ai/openai.service.js';
import { createLogger } from '../../shared/utils/logger.js';

const logger = createLogger('payment-service');

export class PaymentService {
    private leadRepository: LeadRepository;
    private conversationService: ConversationService;
    private evolutionService: EvolutionService;
    private aiService: OpenAIService;
    private verificationNumber: string;

    constructor() {
        this.leadRepository = getLeadRepository();
        this.conversationService = getConversationService();
        this.evolutionService = getEvolutionService();
        this.aiService = getAIService();

        // Default to strict number if not in env, or use env
        this.verificationNumber = env.PAYMENT_VERIFICATION_NUMBER || '553492200505';
    }

    /**
     * Request payment verification for a lead
     */
    async requestVerification(leadId: string, leadPhone: string, amount?: string): Promise<string> {
        logger.info('Requesting payment verification', { leadId, amount });

        try {
            // Update lead status
            await this.leadRepository.update(leadId, {
                status: 'verifying_payment'
            });

            // Send message to admin
            const adminMessage = `wa.me/${leadPhone}\nDiz ter me enviado R$${amount || '??? (ver print)'}`;

            await this.evolutionService.sendMessage(
                this.verificationNumber,
                adminMessage
            );

            return "Solicitação enviada para verificação.";
        } catch (error) {
            logger.error('Error requesting verification', { leadId, error });
            throw error;
        }
    }

    /**
     * Confirm payment for a lead
     */
    async confirmPayment(leadPhone: string): Promise<void> {
        logger.info('Confirming payment', { leadPhone });

        try {
            // Normalize phone number - try with and without country code
            let lead = await this.leadRepository.findByPhone(leadPhone);

            // If not found, try with Brazil country code (55)
            if (!lead && !leadPhone.startsWith('55')) {
                const phoneWithCountry = '55' + leadPhone;
                logger.info('Lead not found, trying with country code', { phoneWithCountry });
                lead = await this.leadRepository.findByPhone(phoneWithCountry);
            }

            // If still not found, try removing country code
            if (!lead && leadPhone.startsWith('55')) {
                const phoneWithoutCountry = leadPhone.substring(2);
                logger.info('Lead not found, trying without country code', { phoneWithoutCountry });
                lead = await this.leadRepository.findByPhone(phoneWithoutCountry);
            }

            if (!lead) {
                logger.warn('Lead not found for confirmation', { leadPhone });
                return;
            }

            // Update status
            await this.leadRepository.update(lead.id, {
                status: 'payment_confirmed'
            });

            // Generate context for AI
            const context = await this.conversationService.getContext(lead);

            // Notify AI to generate "Payment Confirmed" message
            // We synthesize a system message telling the AI the payment is confirmed
            // and it should send the product link.
            const systemInstruction = `
      [SISTEMA]: O pagamento foi confirmado!
      Ação necessária: Agradeça e envie o produto/link agora mesmo.
      `;

            const { response } = await this.aiService.generateResponse({
                context,
                userMessage: systemInstruction
            });

            // Save the exchange (System -> AI Response)
            // We log the system instruction as a 'user' role but marked clearly or just inject response
            // Better to just save the Assistant's response.
            await this.conversationService.saveAssistantMessage(lead.id, response);

            // Send to user - use lead.phone_number from database to ensure correct format
            await this.evolutionService.sendSplitMessages(lead.phone_number, response);

        } catch (error) {
            logger.error('Error confirming payment', { leadPhone, error });
            throw error;
        }
    }

    /**
     * Check for pending verifications older than 24h
     */
    async checkPendingVerifications(): Promise<void> {
        logger.info('Checking pending verifications');

        try {
            // Ideally we should have a repository method for this query
            // For now, we fetch all and filter (not scalable but works for prototype)
            // OR we add a method to LeadRepository. 
            // Since I can't easily add a method without reading the file again and hoping, 
            // I will trust the repository has basic access or I'll use direct Supabase here for the query 
            // if I had access to the client.
            // Wait, I can import supabase from config.

            const { supabase } = await import('../../config/supabase.js');

            const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

            const { data: leads, error } = await supabase
                .from('leads')
                .select('*')
                .eq('status', 'verifying_payment')
                .lt('last_interaction_at', twentyFourHoursAgo);

            if (error) {
                throw error;
            }

            if (!leads || leads.length === 0) {
                return;
            }

            logger.info('Found leads to auto-confirm', { count: leads.length });

            for (const lead of leads) {
                await this.confirmPayment(lead.phone_number);
            }

        } catch (error) {
            logger.error('Error checking pending verifications', { error });
        }
    }
}

// Singleton instance
let serviceInstance: PaymentService | null = null;

export function getPaymentService(): PaymentService {
    if (!serviceInstance) {
        serviceInstance = new PaymentService();
    }
    return serviceInstance;
}
