import pino, { Logger as PinoLogger } from 'pino';
import { env } from '../../config/environment.js';

const baseLogger = pino({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  transport:
    env.NODE_ENV !== 'production'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
});

type LogFn = (msg: string, data?: Record<string, unknown>) => void;

interface Logger {
  debug: LogFn;
  info: LogFn;
  warn: LogFn;
  error: LogFn;
}

function wrapLogger(pinoLogger: PinoLogger): Logger {
  return {
    debug: (msg: string, data?: Record<string, unknown>) => {
      if (data) {
        pinoLogger.debug(data, msg);
      } else {
        pinoLogger.debug(msg);
      }
    },
    info: (msg: string, data?: Record<string, unknown>) => {
      if (data) {
        pinoLogger.info(data, msg);
      } else {
        pinoLogger.info(msg);
      }
    },
    warn: (msg: string, data?: Record<string, unknown>) => {
      if (data) {
        pinoLogger.warn(data, msg);
      } else {
        pinoLogger.warn(msg);
      }
    },
    error: (msg: string, data?: Record<string, unknown>) => {
      if (data) {
        pinoLogger.error(data, msg);
      } else {
        pinoLogger.error(msg);
      }
    },
  };
}

export const logger = wrapLogger(baseLogger);

export function createLogger(module: string): Logger {
  return wrapLogger(baseLogger.child({ module }));
}
