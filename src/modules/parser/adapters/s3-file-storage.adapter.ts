import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import { IFileStorage } from '../ports/file-storage.port';

@Injectable()
export class S3FileStorageAdapter implements IFileStorage {
  private readonly logger = new Logger(S3FileStorageAdapter.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService) {
    const accessKeyId = this.config.get<string>('aws.accessKeyId') ?? '';
    this.client = new S3Client({
      region: this.config.get<string>('aws.region') || undefined,
      ...(accessKeyId
        ? {
            credentials: {
              accessKeyId,
              secretAccessKey: this.config.get<string>('aws.secretAccessKey') ?? '',
            },
          }
        : {}),
    });
    this.bucket = this.config.get<string>('aws.s3ParserBucket') ?? '';
  }

  getBucket(): string {
    return this.bucket;
  }

  buildKey(organizationId: string): string {
    return `${organizationId}/${randomUUID()}.xlsx`;
  }

  async uploadStream(key: string, body: Readable, contentType: string): Promise<void> {
    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      },
    });
    await upload.done();
    this.logger.log(`Uploaded s3://${this.bucket}/${key}`);
  }

  async downloadStream(key: string): Promise<Readable> {
    const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const location = `s3://${this.bucket}/${key}`;
    const body = response.Body as Readable | { transformToWebStream?: () => ReadableStream } | undefined;
    if (!body) {
      throw new Error(`S3 object body is missing: ${location}`);
    }
    if (body instanceof Readable) return body;
    if (typeof body.transformToWebStream === 'function') {
      return Readable.fromWeb(body.transformToWebStream() as Parameters<typeof Readable.fromWeb>[0]);
    }
    throw new Error(`S3 object body is not a readable stream: ${location}`);
  }
}
