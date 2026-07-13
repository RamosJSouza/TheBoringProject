import { PARSER_ALLOWED_MIME } from '../parser.constants';
import { buildParserUploadMulterOptions } from './parser-upload.interceptor';

describe('buildParserUploadMulterOptions', () => {
  it('sets fileSize limit from megabytes', () => {
    const options = buildParserUploadMulterOptions(50);
    expect(options.limits.fileSize).toBe(50 * 1024 * 1024);
  });

  it('rejects non-xlsx mime types', () => {
    const options = buildParserUploadMulterOptions(10);
    const cb = jest.fn();
    options.fileFilter({} as Express.Request, { mimetype: 'text/plain' } as Express.Multer.File, cb);
    expect(cb).toHaveBeenCalledWith(expect.any(Error), false);
  });

  it('accepts allowed xlsx mime type', () => {
    const options = buildParserUploadMulterOptions(10);
    const cb = jest.fn();
    options.fileFilter({} as Express.Request, { mimetype: PARSER_ALLOWED_MIME } as Express.Multer.File, cb);
    expect(cb).toHaveBeenCalledWith(null, true);
  });
});
