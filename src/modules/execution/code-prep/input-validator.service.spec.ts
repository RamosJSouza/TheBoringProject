import { InputValidatorService } from './input-validator.service';
import type { LogicTranslatorFunction } from '@/modules/translation-pipeline/schemas/logic-translator.schema';

describe('InputValidatorService', () => {
  const service = new InputValidatorService();
  const fn = (params: { name: string; tsType: string }[]): LogicTranslatorFunction => ({
    ruleId: 'Sheet1!A1',
    name: 'calc_A1',
    code: 'export const calc_A1 = () => 1;',
    inputParameters: params as LogicTranslatorFunction['inputParameters'],
    dependsOn: [],
  });

  it('passes when inputs match', () => {
    expect(service.validate(fn([{ name: 'x', tsType: 'number' }]), { x: 42 }).ok).toBe(true);
  });

  it('fails on unknown keys', () => {
    const r = service.validate(fn([{ name: 'x', tsType: 'number' }]), { x: 1, y: 2 });
    expect(r.ok).toBe(false);
  });

  it('fails on missing keys', () => {
    const r = service.validate(fn([{ name: 'x', tsType: 'number' }]), {});
    expect(r.ok).toBe(false);
  });

  it('fails on type mismatch', () => {
    const r = service.validate(fn([{ name: 'x', tsType: 'number' }]), { x: 'bad' });
    expect(r.ok).toBe(false);
  });

  it('rejects payload above 256 KiB', () => {
    const r = service.validate(fn([{ name: 'x', tsType: 'string' }]), { x: 'x'.repeat(300 * 1024) });
    expect(r.ok).toBe(false);
  });
});
