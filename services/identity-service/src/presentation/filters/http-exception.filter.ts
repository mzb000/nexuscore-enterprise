import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { DomainException } from '../../domain/exceptions/domain.exceptions';

const DOMAIN_STATUS: Record<string, number> = {
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  TOKEN_REVOKED_REUSE_DETECTED: HttpStatus.UNAUTHORIZED,
  ACCOUNT_DISABLED: HttpStatus.FORBIDDEN,
  ACCOUNT_LOCKED: 423, // Locked; missing from the HttpStatus enum
  USER_ALREADY_EXISTS: HttpStatus.CONFLICT,
};

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected internal error occurred.';
    let errorCode = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      message = typeof res === 'object' && (res as any).message ? (res as any).message : exception.message;
      errorCode = 'HTTP_EXCEPTION';
    } else if (exception instanceof DomainException) {
      status = DOMAIN_STATUS[exception.code] ?? HttpStatus.BAD_REQUEST;
      message = exception.message;
      errorCode = exception.code;
    } else {
      this.logger.error('Unhandled exception', exception instanceof Error ? exception.stack : exception);
    }

    // RFC 7807 Problem Details Standard
    response.status(status).type('application/problem+json').json({
      type: `https://nexuscore.io/errors/${errorCode.toLowerCase()}`,
      title: errorCode,
      status,
      detail: message,
      timestamp: new Date().toISOString(),
    });
  }
}
