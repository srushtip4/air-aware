import type { Response } from 'express';
import type { ServerLogger } from '../../lib/security';
import type { ValidationIssue } from '../../lib/validation';

export interface ErrorResponseOptions {
  logger: ServerLogger;
  res: Response;
  level: 'warn' | 'error';
  event: string;
  route: string;
  method: string;
  statusCode: number;
  errorCode: string;
  message: string;
  durationMs?: number;
  issues?: ValidationIssue[];
  detail?: string;
}

export function sendErrorResponse(options: ErrorResponseOptions): void {
  const {
    logger,
    res,
    level,
    event,
    route,
    method,
    statusCode,
    errorCode,
    message,
    durationMs,
    issues,
    detail,
  } = options;

  logger.log({
    level,
    event,
    route,
    method,
    statusCode,
    errorCode,
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(detail ? { detail } : {}),
  });

  res.status(statusCode).json({
    error: message,
    code: errorCode,
    ...(issues ? { issues } : {}),
  });
}
