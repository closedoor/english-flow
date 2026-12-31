import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compileFunction } from "node:vm";
import ts from "typescript";

// Compile the real modules in the test realm so deep comparisons retain their
// normal prototypes. Only explicitly supplied relative imports are available.
async function load(name, imports = {}) {
  const filename = `app/${name}.ts`;
  const source = await readFile(new URL(`../${filename}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const api = {};
  compileFunction(outputText, ["exports", "require"], { filename })(api, (specifier) => {
    assert.ok(Object.hasOwn(imports, specifier), `Unexpected import in ${filename}: ${specifier}`);
    return imports[specifier];
  });
  return api;
}

export const sentenceRanges = await load("sentence-ranges");
export const backupApi = await load("backup-data", { "./sentence-ranges": sentenceRanges });
