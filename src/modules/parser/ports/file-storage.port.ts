import type { Readable } from 'stream';

export const FILE_STORAGE = Symbol('FILE_STORAGE');

export interface IFileStorage {
  getBucket(): string;
  uploadStream(key: string, body: Readable, contentType: string): Promise<void>;
  downloadStream(key: string): Promise<Readable>;
  buildKey(organizationId: string): string;
}
