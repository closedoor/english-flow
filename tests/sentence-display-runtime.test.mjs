import assert from "node:assert/strict";
import test from "node:test";
import { createContentFixture } from "../scripts/sentence-fixture-data.mjs";

const { packs, loadSentences } = await createContentFixture();
const displayed = (await loadSentences()).flat();
const byId = new Map(displayed.map((item) => [item.id, item]));

test("displayed sentence packs retain all 3000 Tatoeba identities plus 300 curated scene items with unique English", () => {
  assert.equal(displayed.length, 3300);
  assert.equal(byId.size, 3300);
  assert.equal(new Set(displayed.map((item) => item.text.toLowerCase())).size, 3300);
  assert.equal(new Set(displayed.map((item) => item.translation)).size, 3300);
  const categories = new Set(["airport", "hotel", "cafe", "restaurant", "daily", "travel", "help", "shopping"]);
  for (const item of displayed) {
    assert.ok(categories.has(item.category), `invalid displayed category ${item.category} on ${item.id}`);
    const count = item.text.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)?.length ?? 0;
    const [min, max] = item.length === "short" ? [2, 7] : item.length === "medium" ? [8, 12] : [13, 18];
    assert.ok(count >= min && count <= max, `sentence ${item.id} respects its learning band`);
  }
  for (const band of ["short", "medium", "long"]) {
    for (const category of categories) {
      const matches = displayed.filter((item) => item.length === band && item.category === category);
      assert.ok(matches.length >= 20, `${band}/${category} should have at least 20 practical sentences (got ${matches.length})`);
    }
  }
  for (const original of packs["tatoeba-sentences"].flat()) {
    const item = byId.get(original.id);
    for (const field of ["id", "sourceId", "translationId", "author", "translationAuthor", "length"]) assert.equal(item[field], original[field]);
    if (item.text !== original.text || item.translation !== original.translation) assert.equal(item.adapted, true);
  }
});

test("corrected learner Chinese preserves payment, duration, comparison, frequency and idiomatic meaning", () => {
  for (const [id, meaning] of [
    [479, /付多少/], [513, /聊一会儿/], [743, /那所学校/], [1302, /和他一样快/],
    [1688, /再做熟一点/], [1895, /随时打电话/], [1989, /成功赶上/],
    [2239, /每周.*几次/], [2370, /个子最矮/], [2553, /接受.*录用/],
    [2795, /退出比赛/], [2859, /小节.*欢呼/],
  ]) assert.match(byId.get(id).translation, meaning);
  assert.doesNotMatch(byId.get(1498).translation, /我保证/);
});
