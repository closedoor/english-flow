import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

// Exercise the page's filtering and setup counts together. Older baselines
// compute counts in renderSentenceSetup; newer pages use memoized values.
export async function compileSentenceBrowser(source) {
  const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let normalize, packMap, setup;
  const calculations = [];
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'normalized') normalize = node.getText(ast);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const name = node.name.text;
      if (name === 'SENTENCE_PACK_BY_BAND') packMap = node.getText(ast);
      if (name === 'renderSentenceSetup') setup = node.initializer.body.statements;
      if (['filteredSentences', 'sentenceSavedSet', 'sentenceDifficultSet', 'sentenceSelectionStats'].includes(name)) {
        calculations.push(`const ${node.getText(ast)};`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(normalize && packMap && setup && calculations.length, 'Missing sentence browser calculations');
  const preamble = setup.slice(0, setup.findIndex(ts.isReturnStatement)).map(node => node.getText(ast));
  const js = ts.transpileModule(`
    ${normalize}
    const ${packMap};
    const useMemo = compute => compute();
    export function run(state) {
      const { sentenceBand, sentenceCategory, sentenceSearch, sentenceSavedOnly, sentenceReviewOnly,
              sentencePacks, sentenceSaved, sentenceDifficult } = state;
      ${calculations.join('\n')}
      ${preamble.join('\n')}
      return { ids: filteredSentences.map(item => item.id), availableCount, difficultInSelection };
    }`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return (await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)).run;
}

const packNumbers = [1, 2, 3];
function readPacks(kind) {
  return Promise.all(packNumbers.map(async n => {
    const url = new URL(`../public/data/${kind}-${n}.json`, import.meta.url);
    return JSON.parse(await readFile(url, 'utf8'));
  }));
}

// Use fresh production loaders for each fixture. Only the network boundary
// is replaced. Keep the canonical packs available for before/after checks.
export async function createContentFixture({ includeWords = false } = {}) {
  const names = ['sentence-data', 'sentence-corrections', 'sentence-curated', 'sentence-ranges'];
  const packs = { 'tatoeba-sentences': await readPacks('tatoeba-sentences') };
  if (includeWords) {
    names.push('data', 'word-corrections', 'word-data');
    packs['ngsl-words'] = await readPacks('ngsl-words');
  }
  const sources = Object.fromEntries(await Promise.all(names.map(async name => [
    name, await readFile(new URL(`../app/${name}.ts`, import.meta.url), 'utf8'),
  ])));
  const modules = new Map();
  function load(name) {
    if (name === 'content-loader') return {
      CONTENT_REVISION: 'fixture',
      async fetchJsonWithRecovery(url, validate) {
        const match = /^\/data\/(ngsl-words|tatoeba-sentences)-([123])\.json\?rev=fixture$/.exec(url);
        assert.ok(match && Object.hasOwn(packs, match[1]), `Unexpected content request: ${url}`);
        const value = structuredClone(packs[match[1]][Number(match[2]) - 1]);
        assert.equal(validate(value), true, `Production validator rejected ${url}`);
        return value;
      },
    };
    if (modules.has(name)) return modules.get(name).exports;
    assert.ok(Object.hasOwn(sources, name), `Unexpected module: ${name}`);
    const compiledModule = { exports: {} };
    modules.set(name, compiledModule);
    const filename = `app/${name}.ts`;
    const compiled = ts.transpileModule(sources[name], {
      fileName: filename,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
      reportDiagnostics: true,
    });
    assert.deepEqual(compiled.diagnostics.filter(item => item.category === ts.DiagnosticCategory.Error), [], filename);
    vm.runInNewContext(compiled.outputText, {
      module: compiledModule, exports: compiledModule.exports,
      require(specifier) { return load(specifier.replace(/^\.\//, '')); },
    }, { filename });
    return compiledModule.exports;
  }
  return {
    packs,
    async loadSentences() {
      const { loadSentencePack } = load('sentence-data');
      return structuredClone(await Promise.all(packNumbers.map(n => loadSentencePack(n))));
    },
    async loadWords() {
      return structuredClone((await load('word-data').loadWordData()).words);
    },
  };
}

export async function loadSentenceFixturePacks() {
  const fixture = await createContentFixture();
  const displayed = await fixture.loadSentences();
  return Object.fromEntries(packNumbers.map(n => [n, displayed[n - 1]]));
}
