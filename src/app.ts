import express, { Express, Request, Response, NextFunction } from 'express';
import routes from './routes/index.js';
import { errorHandler } from './shared/middleware/error-handler.js';
import { createLogger } from './shared/utils/logger.js';
import { getPaymentService } from './modules/payment/payment.service.js';

const logger = createLogger('app');

export function createApp(): Express {
  const app = express();

  // Body parsing middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Request logging middleware
  app.use((req: Request, _res: Response, next: NextFunction) => {
    logger.debug('Incoming request', {
      method: req.method,
      path: req.path,
      ip: req.ip,
    });
    next();
  });

  // API routes
  app.use('/', routes);

  // 404 handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      success: false,
      error: 'Route not found',
    });
  });

  // Error handling middleware
  // Error handling middleware
  app.use(errorHandler);

  // Initialize Payment Service Scheduler
  const paymentService = getPaymentService();
  setInterval(() => {
    paymentService.checkPendingVerifications().catch(err => {
      logger.error('Error in payment verification scheduler', { error: err });
    });
  }, 60 * 60 * 1000); // Check every hour

  return app;
}
