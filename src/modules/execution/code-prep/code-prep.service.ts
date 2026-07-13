import { Injectable } from '@nestjs/common';
import * as ts from 'typescript';

@Injectable()
export class CodePrepService {
  wrapSingleFunction(tsSource: string, functionName: string): string {
    if (!functionName) throw new Error('functionName is required');
    const body = this.stripExportKeyword(this.stripTypes(tsSource));
    return `${body}
const __result = ${functionName}(INPUTS);
JSON.stringify(__result === undefined ? null : __result);`;
  }

  private stripTypes(source: string): string {
    return ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.ESNext,
        removeComments: true,
        strict: false,
      },
    }).outputText;
  }

  private stripExportKeyword(js: string): string {
    return js.replace(/\bexport\s+/g, '');
  }
}
