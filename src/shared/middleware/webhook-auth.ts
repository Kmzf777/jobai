import { Request, Response, NextFunction } from 'express';
import { env } from '../../config/environment.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('webhook-auth');

/**
 * Middleware to validate webhook requests from Evolution API
 * Evolution API sends the API key in the 'apikey' header
 */
export function webhookAuth(req: Request, res: Response, next: NextFunction): void {
  const apiKey = req.headers['apikey'] as string;

  // In development, allow requests without API key for testing
  if (env.NODE_ENV === 'development' && !apiKey) {
    logger.debug('Development mode: skipping webhook authentication');
    next();
    return;
  }

  // Allow localhost requests (Evolution API running locally)
  const isLocalhost = req.ip === '::ffff:127.0.0.1' || req.ip === '127.0.0.1' || req.ip === '::1';
  if (isLocalhost && !apiKey) {
    logger.debug('Localhost request: skipping webhook authentication', { ip: req.ip });
    next();
    return;
  }

  if (!apiKey) {
    logger.warn('Webhook request without API key', {
      ip: req.ip,
      path: req.path,
    });
    res.status(401).json({ error: 'Unauthorized: Missing API key' });
    return;
  }

  if (apiKey !== env.EVOLUTION_API_KEY) {
    logger.warn('Webhook request with invalid API key', {
      ip: req.ip,
      path: req.path,
    });
    res.status(401).json({ error: 'Unauthorized: Invalid API key' });
    return;
  }

  next();
}
