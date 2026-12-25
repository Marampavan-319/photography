import { EventEmitter } from 'node:events';
import type { Server } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { createLogger } from '../../src/config/logger';
import { JobRegistry } from '../../src/jobs';
import {
  attachServerErrorHandler,
  configureHttpServerTimeouts,
  createGracefulShutdownHandler,
} from '../../src/server';

describe('Graceful shutdown handler', () => {
  it('stops registered background jobs, closes server, and exits cleanly', async () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const logger = createLogger(config);
    const jobRegistry = new JobRegistry();
    const stopSpy = vi.fn().mockResolvedValue(undefined);
    jobRegistry.register({ name: 'test-job', stop: stopSpy });

    const closeMock = vi.fn((cb: (err?: Error) => void) => cb());
    const server = { close: closeMock } as unknown as Server;
    const exitMock = vi.fn();

    const shutdown = createGracefulShutdownHandler({
      server,
      logger,
      jobRegistry,
      shutdownTimeoutMs: 5000,
      exit: exitMock,
    });

    await shutdown('SIGTERM', 0);

    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(closeMock).toHaveBeenCalledTimes(1);
    expect(exitMock).toHaveBeenCalledWith(0);
    expect(jobRegistry.size()).toBe(0);

    // Duplicate signal should be ignored
    await shutdown('SIGINT', 0);
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it('exits with code 1 if closing the HTTP server fails', async () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const logger = createLogger(config);
    const jobRegistry = new JobRegistry();

    const closeMock = vi.fn((cb: (err?: Error) => void) => cb(new Error('close failed')));
    const server = { close: closeMock } as unknown as Server;
    const exitMock = vi.fn();

    const shutdown = createGracefulShutdownHandler({
      server,
      logger,
      jobRegistry,
      shutdownTimeoutMs: 5000,
      exit: exitMock,
    });

    await shutdown('SIGTERM', 0);

    expect(exitMock).toHaveBeenCalledWith(1);
  });

  it('configures bounded HTTP server timeouts to prevent slowloris and proxy keep-alive races', () => {
    const server = {} as Server;
    configureHttpServerTimeouts(server);

    expect(server.requestTimeout).toBe(30_000);
    expect(server.headersTimeout).toBe(15_000);
    expect(server.keepAliveTimeout).toBe(62_000);
  });

  it('logs fatal port-binding errors and exits with code 1', () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const logger = createLogger(config);
    const fatalSpy = vi.spyOn(logger, 'fatal').mockImplementation(() => undefined);
    const emitter = new EventEmitter() as unknown as Server;
    const exitMock = vi.fn();

    attachServerErrorHandler(emitter, logger, config, exitMock);
    const err = Object.assign(new Error('listen EADDRINUSE: address already in use'), {
      code: 'EADDRINUSE',
    });
    emitter.emit('error', err);

    expect(fatalSpy).toHaveBeenCalledTimes(1);
    expect(exitMock).toHaveBeenCalledWith(1);
  });
});
