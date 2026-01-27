import { Router } from 'express';
import { getWebhookController } from '../modules/webhook/webhook.controller.js';
import { webhookAuth } from '../shared/middleware/webhook-auth.js';

const router = Router();
const controller = getWebhookController();

// Apply webhook authentication middleware
router.use(webhookAuth);

/**
 * POST /webhook/message
 * Receives messages from Evolution API
 */
router.post('/message', controller.handleMessage);

/**
 * POST /webhook/message/:event
 * Evolution API v2.x adds event type to URL (e.g., /messages-upsert)
 */
router.post('/message/:event', controller.handleMessage);

/**
 * GET /webhook/test
 * Test endpoint to verify webhook is working
 */
router.get('/test', controller.test);

export default router;
