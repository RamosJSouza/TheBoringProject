import { randomUUID } from 'crypto';
import * as os from 'os';
import { BadRequestException, CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import type { Observable } from 'rxjs';
import { PARSER_ALLOWED_MIME } from '../parser.constants';

export function buildParserUploadMulterOptions(maxFileSizeMb: number) {
  const maxBytes = maxFileSizeMb * 1024 * 1024;
  return {
    storage: diskStorage({
      destination: os.tmpdir(),
      filename: (_req: Express.Request, _file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
        cb(null, `${randomUUID()}.xlsx`);
      },
    }),
    limits: { fileSize: maxBytes },
    fileFilter: (_req: Express.Request, file: Express.Multer.File, cb: (error: Error | null, acceptFile: boolean) => void) => {
      if (file.mimetype !== PARSER_ALLOWED_MIME) {
        cb(new BadRequestException('Only .xlsx files are allowed'), false);
        return;
      }
      cb(null, true);
    },
  };
}

@Injectable()
export class ParserUploadInterceptor implements NestInterceptor {
  private readonly delegate: NestInterceptor;

  constructor(config: ConfigService) {
    const maxMb = config.get<number>('parser.maxFileSizeMb') ?? 50;
    const InterceptorClass = FileInterceptor('file', buildParserUploadMulterOptions(maxMb));
    this.delegate = new InterceptorClass();
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> | Promise<Observable<unknown>> {
    return this.delegate.intercept(context, next);
  }
}
