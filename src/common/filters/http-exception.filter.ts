import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';

const UNIQUE_VIOLATION_CODE = '23505';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    const takenField = this.getTakenField(exception);

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      message = this.getMessage(exception.getResponse());
    } else if (takenField) {
      status = HttpStatus.UNPROCESSABLE_ENTITY;
      message = `${takenField[0].toUpperCase()}${takenField.slice(1)} has been taken`;
    }

    this.logger.error(`[${request.method}] ${request.url} → ${JSON.stringify(message)}`);

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      message,
    });
  }

  private getTakenField(exception: unknown): string | undefined {
    if (!(exception instanceof QueryFailedError)) {
      return undefined;
    }

    const { code, detail } = exception.driverError as { code?: string; detail?: string };

    return code === UNIQUE_VIOLATION_CODE ? detail?.match(/\((\w+)\)=/)?.[1] : undefined;
  }

  private getMessage(response: string | object): string | string[] {
    if (typeof response === 'string') {
      return response;
    }

    const { message } = response as { message?: string | string[] };

    return message ?? JSON.stringify(response);
  }
}
