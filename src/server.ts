import { createApp } from './app.js';
import { env } from './config/environment.js';
import { logger } from './shared/utils/logger.js';
import { getBufferService } from './modules/message-buffer/buffer.service.js';

const app = createApp();
const PORT = env.PORT;

// Graceful shutdown handling
let isShuttingDown = false;

function shutdown(signal: string) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}. Starting graceful shutdown...`);

  // Flush any pending messages in the buffer
  const bufferService = getBufferService();
  bufferService.flushAll();

  // Give time for pending operations to complete
  setTimeout(() => {
    logger.info('Shutdown complete');
    process.exit(0);
  }, 5000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
app.listen(PORT, () => {
  logger.info(`Server started`, {
    port: PORT,
    env: env.NODE_ENV,
    timezone: env.DEFAULT_TIMEZONE,
  });

  logger.info('Endpoints available:', {
    health: `http://localhost:${PORT}/health`,
    readiness: `http://localhost:${PORT}/health/ready`,
    webhook: `http://localhost:${PORT}/webhook/message`,
  });
});
