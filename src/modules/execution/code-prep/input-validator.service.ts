import { Injectable } from '@nestjs/common';
import type { LogicTranslatorFunction } from '@/modules/translation-pipeline/schemas/logic-translator.schema';
import { MAX_PAYLOAD_BYTES } from '../execution.constants';

type ValidationResult =
  | { ok: true; payloadJson: string }
  | { ok: false; error: string };

const PASSTHROUGH_TYPES = new Set(['unknown', 'Ctx']);

@Injectable()
export class InputValidatorService {
  validate(fn: LogicTranslatorFunction, inputs: Record<string, unknown>): ValidationResult {
    const payloadJson = JSON.stringify(inputs);
    if (Buffer.byteLength(payloadJson, 'utf8') > MAX_PAYLOAD_BYTES) {
      return { ok: false, error: 'payload exceeds 256 KiB' };
    }
    const declared = new Set(fn.inputParameters.map((p) => p.name));
    const provided = new Set(Object.keys(inputs));
    for (const key of provided) {
      if (!declared.has(key)) return { ok: false, error: `unexpected input: ${key}` };
    }
    for (const param of fn.inputParameters) {
      if (!provided.has(param.name)) return { ok: false, error: `missing input: ${param.name}` };
      const value = inputs[param.name];
      if (!this.matchesType(value, param.tsType)) {
        return { ok: false, error: `input ${param.name} must be ${param.tsType}` };
      }
    }
    return { ok: true, payloadJson };
  }

  private matchesType(value: unknown, tsType: string): boolean {
    switch (tsType) {
      case 'string':
        return typeof value === 'string';
      case 'number':
        return typeof value === 'number' && Number.isFinite(value);
      case 'boolean':
        return typeof value === 'boolean';
      case 'Date':
        return typeof value === 'string' || value instanceof Date;
      default:
        return PASSTHROUGH_TYPES.has(tsType);
    }
  }
}
