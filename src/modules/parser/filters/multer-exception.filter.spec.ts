import { MulterError } from 'multer';
import { cleanupUploadTemp, mapMulterError, removeTempFile } from './multer-exception.filter';

jest.mock('fs/promises', () => ({
  unlink: jest.fn(async () => undefined),
}));

import { unlink } from 'fs/promises';

const unlinkMock = unlink as jest.MockedFunction<typeof unlink>;

describe('mapMulterError', () => {
  it('maps LIMIT_FILE_SIZE to a BadRequestException', () => {
    const err = new MulterError('LIMIT_FILE_SIZE');
    const mapped = mapMulterError(err);
    expect(mapped.getStatus()).toBe(400);
    expect(mapped.message).toContain('maximum size');
  });

  it('maps other Multer errors to BadRequestException with original message', () => {
    const err = new MulterError('LIMIT_UNEXPECTED_FILE');
    const mapped = mapMulterError(err);
    expect(mapped.getStatus()).toBe(400);
    expect(mapped.message).toContain('Unexpected field');
  });
});

describe('removeTempFile / cleanupUploadTemp', () => {
  beforeEach(() => {
    unlinkMock.mockClear();
    unlinkMock.mockResolvedValue(undefined);
  });

  it('unlinks path when present', async () => {
    await removeTempFile('/tmp/upload.xlsx');
    expect(unlinkMock).toHaveBeenCalledWith('/tmp/upload.xlsx');
  });

  it('no-ops when path is missing', async () => {
    await removeTempFile(undefined);
    expect(unlinkMock).not.toHaveBeenCalled();
  });

  it('ignores ENOENT and warns on other unlink errors', async () => {
    const onWarn = jest.fn();
    unlinkMock.mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'ENOENT' }));
    await removeTempFile('/tmp/gone.xlsx', onWarn);
    expect(onWarn).not.toHaveBeenCalled();

    unlinkMock.mockRejectedValueOnce(Object.assign(new Error('EACCES'), { code: 'EACCES' }));
    await removeTempFile('/tmp/locked.xlsx', onWarn);
    expect(onWarn).toHaveBeenCalledWith(expect.stringContaining('locked.xlsx'));
  });

  it('cleanupUploadTemp reads req.file.path', async () => {
    await cleanupUploadTemp({ file: { path: '/tmp/upload.xlsx' } } as never);
    expect(unlinkMock).toHaveBeenCalledWith('/tmp/upload.xlsx');
  });
});
