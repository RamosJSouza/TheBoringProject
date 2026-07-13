import { ArgumentsHost, BadRequestException, Catch } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { unlink } from 'fs/promises';
import { MulterError } from 'multer';
import type { Request } from 'express';

export function mapMulterError(exception: MulterError): BadRequestException {
  if (exception.code === 'LIMIT_FILE_SIZE') {
    return new BadRequestException('File exceeds maximum size');
  }
  return new BadRequestException(exception.message);
}

export async function removeTempFile(path: string | undefined, onWarn?: (message: string) => void): Promise<void> {
  if (!path) return;
  try {
    await unlink(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    const message = err instanceof Error ? err.message : String(err);
    onWarn?.(`Failed to remove temp upload ${path}: ${message}`);
  }
}

export async function cleanupUploadTemp(req: Request | undefined, onWarn?: (message: string) => void): Promise<void> {
  const file = req?.file as Express.Multer.File | undefined;
  await removeTempFile(file?.path, onWarn);
}

@Catch(MulterError)
export class MulterExceptionFilter extends BaseExceptionFilter {
  catch(exception: MulterError, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    void cleanupUploadTemp(req);
    super.catch(mapMulterError(exception), host);
  }
}
