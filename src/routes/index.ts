import { Router } from 'express';
import healthRoutes from './health.routes.js';
import webhookRoutes from './webhook.routes.js';

const router = Router();

// Health check routes
router.use('/health', healthRoutes);

// Webhook routes
router.use('/webhook', webhookRoutes);

export default router;
