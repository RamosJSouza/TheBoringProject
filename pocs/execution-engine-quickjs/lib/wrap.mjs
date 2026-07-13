import ts from 'typescript';

export function stripTypes(source) {
  return ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      removeComments: true,
      strict: false,
    },
  }).outputText;
}

export function stripExportKeyword(js) {
  return js.replace(/\bexport\s+/g, '');
}

export function wrapForQuickJS(tsSource, functionName) {
  const body = stripExportKeyword(stripTypes(tsSource));
  return `${body}
const __result = ${functionName}(INPUTS);
JSON.stringify(__result === undefined ? null : __result);`;
}
