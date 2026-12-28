import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Request } from 'express';
import type { Logger } from 'pino';
import pinoHttp from 'pino-http';

/**
 * Creates HTTP structured request logging middleware correlated via requestId.
 */
export function createRequestLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId(req: IncomingMessage) {
      return (req as Request).requestId ?? 'unknown';
    },
    customLogLevel(_req: IncomingMessage, res: ServerResponse, err?: Error) {
      if (err || res.statusCode >= 500) {
        return 'error';
      }
      if (res.statusCode >= 400) {
        return 'warn';
      }
      return 'info';
    },
    customProps(req: IncomingMessage) {
      return {
        requestId: (req as Request).requestId,
      };
    },
    serializers: {
      req(req: IncomingMessage & { method?: string; url?: string; remoteAddress?: string }) {
        return {
          method: req.method,
          url: req.url,
          remoteAddress: req.remoteAddress,
        };
      },
      res(res: ServerResponse) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  });
}
