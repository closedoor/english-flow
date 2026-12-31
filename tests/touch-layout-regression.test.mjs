import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../app/page.tsx', import.meta.url), 'utf8');
const styles = await readFile(new URL('../app/globals.css', import.meta.url), 'utf8');
const ast = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function arrow(name) {
  let result;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) result = node.initializer.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(result, `Missing actual production handler ${name}`);
  return result;
}
function fixture() {
  class Element { constructor(interactive = false) { this.interactive = interactive; } closest() { return this.interactive; } }
  const touchStart = { current: null };
  const code = ts.transpileModule(`const hasCardSelection=${arrow('hasCardSelection')}; const cancelMultiCardSwipe=${arrow('cancelMultiCardSwipe')}; const beginCardSwipe=${arrow('beginCardSwipe')}; const endCardSwipe=${arrow('endCardSwipe')};`, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const { beginCardSwipe, endCardSwipe, cancelMultiCardSwipe } = new Function('touchStart', 'Element', `${code};return {beginCardSwipe,endCardSwipe,cancelMultiCardSwipe};`)(touchStart, Element);
  const moved=[];
  return { touchStart, capture:cancelMultiCardSwipe, begin:beginCardSwipe, end:event=>endCardSwipe(event,direction=>moved.push(direction)), moved, Element };
}
const finger=(x,y=100,identifier=1)=>({clientX:x,clientY:y,identifier});
const defaultCard={ownerDocument:{getSelection:()=>null}};
const event=(touches,changedTouches=[],target={},currentTarget=defaultCard)=>({touches,changedTouches,target,currentTarget});

test('single-finger horizontal swipes retain forward and backward navigation',()=>{
  const f=fixture();
  f.begin(event([finger(200)])); f.end(event([], [finger(80)]));
  f.begin(event([finger(80)])); f.end(event([], [finger(200)]));
  assert.deepEqual(f.moved,[1,-1]); assert.equal(f.touchStart.current,null);
});
test('pinching with two fingers cancels a swipe without navigating',()=>{
  const f=fixture();
  f.begin(event([finger(220)])); f.begin(event([finger(220),finger(50,100,2)]));
  f.end(event([finger(50,100,2)], [finger(80)])); f.end(event([], [finger(50,100,2)]));
  assert.deepEqual(f.moved,[]);
});
test('gestures starting with two fingers never become card navigation',()=>{
  const f=fixture();
  f.begin(event([finger(200),finger(10,100,2)])); f.end(event([], [finger(80)]));
  assert.deepEqual(f.moved,[]);
});
test('remaining fingers, empty touch lists and a different finger are ignored safely',()=>{
  const f=fixture();
  for (const end of [event([],[]),event([finger(50,100,2)],[finger(80)]),event([],[finger(80,100,2)]),event([],[finger(80),finger(10,100,2)])]) {
    f.begin(event([finger(200)])); assert.doesNotThrow(()=>f.end(end)); assert.equal(f.touchStart.current,null);
  }
  assert.deepEqual(f.moved,[]);
});
test('vertical scrolling and short movements cannot navigate or reuse stale gestures',()=>{
  const f=fixture();
  for (const end of [finger(100,260),finger(160),finger(130,170)]) {
    f.begin(event([finger(200)])); f.end(event([],[end]));
  }
  f.end(event([],[finger(10)])); assert.deepEqual(f.moved,[]);
});
test('touches beginning on interactive controls are not card swipes',()=>{
  const f=fixture(); f.begin(event([finger(200)],[],new f.Element(true))); f.end(event([],[finger(10)]));
  assert.deepEqual(f.moved,[]);
});
test('two fingers starting on separate controls cannot finish as a swipe; a new card does not inherit the old drag',()=>{
  const f=fixture();
  f.begin(event([finger(220)]));
  f.capture(event([finger(220),finger(80,120,2)]));
  f.end(event([],[finger(20)]));
  f.begin(event([finger(220)]));
  f.end(event([],[finger(20)],{}, {...defaultCard}));
  assert.deepEqual(f.moved,[]);
  f.begin(event([finger(220)])); f.end(event([],[finger(20)]));
  assert.deepEqual(f.moved,[1], 'the next fresh gesture still works');
});
test('selecting or adjusting card text keeps the card in place, even if the selection changes before release',()=>{
  let selection=null;
  const selectedNode={};
  const card={ownerDocument:{getSelection:()=>selection},contains:node=>node===selectedNode};
  const range={isCollapsed:false,anchorNode:selectedNode,focusNode:selectedNode};
  const f=fixture();
  for (const [atStart,atEnd] of [[range,null],[null,range],[range,range]]) {
    selection=atStart; f.begin(event([finger(220)],[],{},card));
    selection=atEnd; f.end(event([],[finger(20)],{},card));
  }
  assert.deepEqual(f.moved,[]);
  selection={isCollapsed:false,anchorNode:{},focusNode:{}};
  f.begin(event([finger(220)],[],{},card)); f.end(event([],[finger(20)],{},card));
  assert.deepEqual(f.moved,[1], 'a selection outside this card cannot disable its gestures');
});
test('word and sentence cards share the guarded touch-ending handler',()=>{
  for (const move of ['moveCard','moveSentence']) assert.ok(source.includes(`onTouchEnd={(event) => endCardSwipe(event, ${move})}`));
  assert.equal((source.match(/onTouchCancel=\{\(\) => \{ touchStart.current = null; \}\}/g)||[]).length,2);
});
test('the immersive card page reserves space for the device top safe area',()=>{
  assert.match(styles,/\.page\.learn-page\.immersive-learning\s*\{[^}]*padding:\s*calc\([^;]*env\(safe-area-inset-top\)/);
});
test('quiz pause text has a content-width column and cannot wrap into an icon slot',()=>{
  assert.match(styles,/\.quiz-page \.compact-header\{grid-template-columns:max-content minmax\(0,1fr\) 44px/);
  assert.match(styles,/\.quiz-page \.pause-quiz\{white-space:nowrap\}/);
});

test('swipe cards preserve native pinch zoom as well as vertical scrolling',()=>{
  assert.ok(styles.includes('.word-card,.sentence-study-card{touch-action:pan-y pinch-zoom}'));
});
