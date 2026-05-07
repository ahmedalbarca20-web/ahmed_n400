import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  /** فشل طبقة النقل بين Nest و PostgREST (DNS، TLS، إنترنت، عنوان خاطئ). */
  private isSupabaseTransportFailure(msg: string): boolean {
    const m = msg.toLowerCase();
    return (
      m.includes('fetch failed') ||
      m.includes('failed to fetch') ||
      m.includes('getaddrinfo') ||
      m.includes('enotfound') ||
      m.includes('econnrefused') ||
      m.includes('etimedout') ||
      m.includes('network') ||
      m.includes('socket')
    );
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | object = 'حدث خطأ داخلي في الخادم';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      message =
        typeof exceptionResponse === 'string'
          ? exceptionResponse
          : (exceptionResponse as any)?.message || exception.message;
    } else {
      // PostgREST / Supabase يرجع كائن { message, code, details } وليس دائماً instanceof Error
      const ex = exception as Record<string, unknown> | Error | null;
      const code =
        ex && typeof ex === 'object' && 'code' in ex
          ? String((ex as { code?: string }).code)
          : undefined;
      const rawMsg =
        ex instanceof Error
          ? ex.message
          : ex &&
              typeof ex === 'object' &&
              typeof (ex as { message?: unknown }).message === 'string'
            ? ((ex as { message: string }).message as string)
            : undefined;

      if (code === '23505') {
        status = HttpStatus.CONFLICT;
        message = 'البيانات موجودة مسبقاً';
      } else if (code === '23503') {
        status = HttpStatus.BAD_REQUEST;
        message = 'مرجع غير صالح - تحقق من البيانات المرتبطة';
      } else if (code === '42501') {
        status = HttpStatus.FORBIDDEN;
        message = 'ليس لديك صلاحية للقيام بهذه العملية';
      } else if (rawMsg && this.isSupabaseTransportFailure(rawMsg)) {
        status = HttpStatus.SERVICE_UNAVAILABLE;
        message =
          'تعذر الاتصال بقاعدة البيانات (Supabase). تحقق من الشبكة أو إعدادات SUPABASE_URL.';
      } else if (rawMsg) {
        message = rawMsg;
      }
    }

    this.logger.error(
      `${request.method} ${request.url} → ${status}: ${JSON.stringify(message)}`,
    );

    response.status(status).json({
      success: false,
      statusCode: status,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}
