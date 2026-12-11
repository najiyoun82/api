const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const L = require('../lib.js');
const deck = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/tarot-deck.json'), 'utf8')).cards;
const byId = Object.fromEntries(deck.map((c) => [c.id, c]));
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } }; };

test('날짜 키는 로컬 YYYY-MM-DD', () => {
  assert.strictEqual(L.dateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.strictEqual(L.parseKey('2026-02-30'), null);
  assert.ok(L.parseKey('2026-02-28'));
});
test('기간 키: 개수·끝날짜·월/연 경계', () => {
  const k = L.rangeKeys(30, new Date(2026, 2, 1));
  assert.strictEqual(k.length, 30);
  assert.strictEqual(k[29], '2026-03-01');
  assert.strictEqual(k[0], '2026-01-31');
  assert.strictEqual(L.rangeKeys(365, new Date(2026, 5, 1)).length, 365);
  assert.strictEqual(new Set(L.rangeKeys(365, new Date(2028, 2, 1))).size, 365);
});
test('로컬 추첨: 결정적 rng, 78장 전부 도달 가능', () => {
  assert.strictEqual(L.pickLocal(deck, () => 0).card.id, deck[0].id);
  assert.strictEqual(L.pickLocal(deck, () => 0.999999).card.id, deck[77].id);
  const seen = new Set();
  for (let i = 0; i < 78; i++) seen.add(L.pickLocal(deck, () => (i + 0.5) / 78).card.id);
  assert.strictEqual(seen.size, 78);
});
test('API 성공 시 fetch 정확히 1회, 해당 카드 사용', async () => {
  let calls = 0;
  const fetchFn = async () => { calls++; return { ok: true, json: async () => ({ cards: [{ name_short: 'ar16' }] }) }; };
  const r = await L.drawCard(deck, { fetchFn, rng: () => 0.7 });
  assert.strictEqual(calls, 1);
  assert.strictEqual(r.cardId, 'major-16');
  assert.strictEqual(r.source, 'api');
  assert.strictEqual(r.reversed, false);
});
test('API 실패(예외/HTTP오류/미지의 카드) 시 로컬 폴백, 재시도 없음', async () => {
  for (const f of [async () => { throw new Error('net'); }, async () => ({ ok: false, status: 500 }),
    async () => ({ ok: true, json: async () => ({ cards: [{ name_short: 'zz99' }] }) })]) {
    let calls = 0;
    const r = await L.drawCard(deck, { fetchFn: async (...a) => { calls++; return f(...a); }, rng: () => 0 });
    assert.strictEqual(calls, 1);
    assert.strictEqual(r.source, 'local');
    assert.ok(byId[r.cardId]);
  }
  assert.strictEqual((await L.drawCard(deck, { rng: () => 0 })).source, 'local');
});
test('덱의 apiShort가 API의 78개 코드 형식과 일치', () => {
  assert.strictEqual(new Set(deck.map((c) => c.apiShort)).size, 78);
  assert.ok(deck.every((c) => /^(ar\d\d|(wa|cu|sw|pe)(ac|pa|kn|qu|ki|\d\d))$/.test(c.apiShort)));
});
test('하루 1회만 저장', () => {
  const s = mem();
  const a = L.saveOnce(s, '2026-03-01', { cardId: 'major-00', reversed: false, source: 'api' });
  const b = L.saveOnce(s, '2026-03-01', { cardId: 'major-01', reversed: true, source: 'local' });
  assert.ok(a.saved); assert.ok(!b.saved);
  assert.strictEqual(L.loadRecords(s)['2026-03-01'].cardId, 'major-00');
});
test('손상된 저장 데이터는 무시', () => {
  const s = mem(); s.setItem(L.STORAGE_KEY, '{망가짐');
  assert.deepStrictEqual(L.loadRecords(s), {});
  assert.deepStrictEqual(L.sanitize({ 'bad': { cardId: 'x', reversed: true }, '2026-01-01': { cardId: 'major-00', reversed: 'yes' } }), {});
});
test('가져오기 병합/덮어쓰기', () => {
  const ex = { '2026-03-01': { cardId: 'major-00', reversed: false, source: 'api' } };
  const imp = { records: { '2026-03-01': { cardId: 'major-05', reversed: true }, '2026-03-02': { cardId: 'cups-01', reversed: false }, 'x': {} } };
  const m = L.mergeImport(ex, imp, 'merge');
  assert.strictEqual(m.added, 1); assert.strictEqual(m.records['2026-03-01'].cardId, 'major-00');
  assert.strictEqual(L.mergeImport(ex, imp, 'replace').records['2026-03-01'].cardId, 'major-05');
});
test('집계: 분류·슈트·방향·TOP5·기록일수·기간 밖 제외', () => {
  const keys = L.rangeKeys(7, new Date(2026, 2, 7)); // 03-01 ~ 03-07
  const rec = {
    '2026-03-01': { cardId: 'major-00', reversed: false }, '2026-03-02': { cardId: 'major-00', reversed: true },
    '2026-03-04': { cardId: 'cups-page', reversed: false }, '2026-03-05': { cardId: 'wands-03', reversed: false },
    '2026-02-20': { cardId: 'swords-01', reversed: false },
  };
  const a = L.aggregate(rec, keys, byId);
  assert.strictEqual(a.recorded, 4); assert.strictEqual(a.totalDays, 7);
  assert.deepStrictEqual(a.byCategory, { major: 2, court: 1, minor: 1 });
  assert.deepStrictEqual(a.bySuit, { wands: 1, cups: 1, swords: 0, pentacles: 0 });
  assert.deepStrictEqual(a.orient, { up: 3, rev: 1 });
  assert.strictEqual(a.top[0].id, 'major-00'); assert.strictEqual(a.top[0].count, 2);
  assert.ok(a.top.length <= 5);
  assert.strictEqual(L.aggregate({}, keys, byId).recorded, 0);
});
