import { Injectable } from '@nestjs/common';
import * as ts from 'typescript';
import type { CodeValidatorOutput, LogicTranslatorOutput } from '../types/agent-output.types';

const CTX_PRELUDE = 'interface Ctx { [key: string]: unknown }\n';
const COMPILER_OPTIONS: ts.CompilerOptions = {
  noEmit: true,
  strict: true,
  target: ts.ScriptTarget.ES2020,
  module: ts.ModuleKind.ESNext,
  lib: ['ES2020'],
  skipLibCheck: true,
};

type Issue = CodeValidatorOutput['issues'][number];

@Injectable()
export class GeneratedCodeTypecheckService {
  run(output: LogicTranslatorOutput): CodeValidatorOutput['issues'] {
    if (output.functions.length === 0) return [];

    const virtualSources = new Map<string, { ruleId: string; sourceText: string }>();
    for (const [index, fn] of output.functions.entries()) {
      const safeId = fn.ruleId.replace(/[^a-zA-Z0-9_-]/g, '_');
      virtualSources.set(`${index}_${safeId}.ts`, {
        ruleId: fn.ruleId,
        sourceText: `${CTX_PRELUDE}${fn.code}`,
      });
    }

    const host = this.createVirtualHost(virtualSources);
    const program = ts.createProgram([...virtualSources.keys()], COMPILER_OPTIONS, host);
    const issues: Issue[] = [];

    for (const [fileName, entry] of virtualSources) {
      const sourceFile = program.getSourceFile(fileName);
      if (!sourceFile) continue;
      this.pushDiagnostics(issues, entry.ruleId, program.getSyntacticDiagnostics(sourceFile), 'syntax');
      this.pushDiagnostics(issues, entry.ruleId, program.getSemanticDiagnostics(sourceFile), 'type_error');
    }

    return issues;
  }

  private createVirtualHost(
    virtualSources: Map<string, { ruleId: string; sourceText: string }>,
  ): ts.CompilerHost {
    const host = ts.createCompilerHost(COMPILER_OPTIONS);
    const originalGetSourceFile = host.getSourceFile.bind(host);
    const originalFileExists = host.fileExists.bind(host);
    const originalReadFile = host.readFile?.bind(host);

    host.fileExists = (fileName) => virtualSources.has(fileName) || originalFileExists(fileName);
    host.readFile = (fileName) => virtualSources.get(fileName)?.sourceText ?? originalReadFile?.(fileName);
    host.getSourceFile = (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
      const virtual = virtualSources.get(fileName);
      if (virtual) {
        return ts.createSourceFile(fileName, virtual.sourceText, languageVersion, true, ts.ScriptKind.TS);
      }
      return originalGetSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
    };

    return host;
  }

  private pushDiagnostics(
    issues: Issue[],
    ruleId: string,
    diagnostics: readonly ts.Diagnostic[],
    category: Issue['category'],
  ): void {
    for (const diagnostic of diagnostics) {
      if (diagnostic.category !== ts.DiagnosticCategory.Error) continue;
      issues.push({
        ruleId,
        severity: 'error',
        category,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
      });
    }
  }
}
