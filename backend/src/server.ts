import type { Server } from 'node:http';
import { createApp } from './app';
import { getEnv, type EnvConfig } from './config/env';
import { createLogger } from './config/logger';
import { JobRegistry } from './jobs';
import type { Logger } from 'pino';

export interface ShutdownDependencies {
  server: Server;
  logger: Logger;
  jobRegistry: JobRegistry;
  shutdownTimeoutMs: number;
  exit?: (code: number) => void;
}

/**
 * Registers signal and fatal process error handlers for graceful shutdown.
 */
export function createGracefulShutdownHandler({
  server,
  logger,
  jobRegistry,
  shutdownTimeoutMs,
  exit = (code: number) => process.exit(code),
}: ShutdownDependencies) {
  let isShuttingDown = false;

  return async (signal: string, exitCode = 0): Promise<void> => {
    if (isShuttingDown) {
      logger.warn({ signal }, 'Shutdown already in progress');
      return;
    }
    isShuttingDown = true;

    logger.info({ signal }, 'Initiating graceful shutdown');

    const forceTimer = setTimeout(() => {
      logger.error({ shutdownTimeoutMs }, 'Graceful shutdown timed out; forcing exit');
      exit(1);
    }, shutdownTimeoutMs);
    forceTimer.unref();

    try {
      await jobRegistry.stopAll();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });

      clearTimeout(forceTimer);
      logger.info({ signal }, 'HTTP server closed cleanly');
      exit(exitCode);
    } catch (error) {
      clearTimeout(forceTimer);
      logger.error(
        {
          signal,
          error: error instanceof Error ? { name: error.name, message: error.message } : 'Unknown error',
        },
        'Error during graceful shutdown',
      );
      exit(1);
    }
  };
}

/**
 * Formats a clear terminal startup banner with localhost URLs for developer convenience.
 */
export function formatStartupBanner(
  config: Pick<EnvConfig, 'host' | 'port' | 'apiPrefix' | 'nodeEnv'>,
): string {
  const displayHost =
    config.host === '0.0.0.0' || config.host === '::' ? 'localhost' : config.host;
  const localUrl = `http://${displayHost}:${config.port}`;
  const apiBaseUrl = `${localUrl}${config.apiPrefix}`;
  const healthCheckUrl = `${apiBaseUrl}/health`;

  return [
    '',
    '✓ Mindful Photography Backend is ready!',
    '',
    `Local:        ${localUrl}`,
    `Health Check: ${healthCheckUrl}`,
    `API Base URL: ${apiBaseUrl}`,
    '',
    'Server:       Running',
    `Environment:  ${config.nodeEnv}`,
    `Port:         ${config.port}`,
    '',
  ].join('\n');
}

export function configureHttpServerTimeouts(server: Server): void {
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 62_000;
}

export function attachServerErrorHandler(
  server: Server,
  logger: Logger,
  config: Pick<EnvConfig, 'host' | 'port'>,
  exit: (code: number) => void = (code) => process.exit(code),
): void {
  server.on('error', (error: NodeJS.ErrnoException) => {
    logger.fatal(
      {
        host: config.host,
        port: config.port,
        error: { name: error.name, message: error.message, code: error.code },
      },
      'HTTP server failed to bind or encountered a fatal listener error',
    );
    exit(1);
  });
}

export function bootstrap(customConfig?: EnvConfig): Server {
  const config = customConfig ?? getEnv();
  const logger = createLogger(config);
  const jobRegistry = new JobRegistry();
  const app = createApp({ config, logger });

  const server = app.listen(config.port, config.host, () => {
    logger.info(
      {
        host: config.host,
        port: config.port,
        apiPrefix: config.apiPrefix,
        environment: config.nodeEnv,
      },
      `${config.appName} listening on ${config.host}:${config.port}`,
    );

    if (!config.isTest) {
      process.stdout.write(`${formatStartupBanner(config)}\n`);
    }
  });
  attachServerErrorHandler(server, logger, config);
  configureHttpServerTimeouts(server);

  const shutdown = createGracefulShutdownHandler({
    server,
    logger,
    jobRegistry,
    shutdownTimeoutMs: config.shutdownTimeoutMs,
  });

  process.once('SIGTERM', () => {
    void shutdown('SIGTERM', 0);
  });

  process.once('SIGINT', () => {
    void shutdown('SIGINT', 0);
  });

  process.once('uncaughtException', (error: Error) => {
    logger.fatal({ error: { name: error.name, message: error.message, stack: error.stack } }, 'Uncaught exception');
    void shutdown('uncaughtException', 1);
  });

  process.once('unhandledRejection', (reason: unknown) => {
    logger.fatal(
      {
        reason: reason instanceof Error ? { name: reason.name, message: reason.message } : 'Unhandled promise rejection',
      },
      'Unhandled promise rejection',
    );
    void shutdown('unhandledRejection', 1);
  });

  return server;
}

if (require.main === module) {
  bootstrap();
}
