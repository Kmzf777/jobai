import { Router, Request, Response } from 'express';
import { supabase } from '../config/supabase.js';
import { getEvolutionService } from '../modules/whatsapp/evolution.service.js';
import { asyncHandler } from '../shared/middleware/error-handler.js';

const router = Router();

/**
 * Basic health check
 */
router.get('/', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'agent-vistra',
  });
});

/**
 * Detailed readiness check (checks DB and Evolution API)
 */
router.get(
  '/ready',
  asyncHandler(async (_req: Request, res: Response) => {
    const checks: Record<string, { status: string; error?: string }> = {};

    // Check Supabase
    try {
      const { error } = await supabase.from('leads').select('id').limit(1);
      if (error) {
        checks.database = { status: 'unhealthy', error: error.message };
      } else {
        checks.database = { status: 'healthy' };
      }
    } catch (error: any) {
      checks.database = { status: 'unhealthy', error: error.message };
    }

    // Check Evolution API
    try {
      const evolutionService = getEvolutionService();
      const status = await evolutionService.checkConnection();
      checks.whatsapp = {
        status: status.connected ? 'healthy' : 'unhealthy',
        error: status.connected ? undefined : `State: ${status.state}`,
      };
    } catch (error: any) {
      checks.whatsapp = { status: 'unhealthy', error: error.message };
    }

    const allHealthy = Object.values(checks).every((c) => c.status === 'healthy');

    res.status(allHealthy ? 200 : 503).json({
      status: allHealthy ? 'ready' : 'not ready',
      timestamp: new Date().toISOString(),
      checks,
    });
  })
);

export default router;
