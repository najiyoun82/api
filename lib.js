/* 핵심 로직(추첨·날짜·집계). 브라우저에서는 window.TarotLib, Node에서는 module.exports */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TarotLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const API_URL = 'https://tarotapi.dev/api/v1/cards/random?n=1';
  const STORAGE_KEY = 'tarot.records.v1';
  const PERIODS = { '1m': 30, '3m': 90, '6m': 180, '1y': 365 };
  const pad = (n) => String(n).padStart(2, '0');

  // 사용자 기기의 로컬 시간대 기준 YYYY-MM-DD
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseKey(k) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return dateKey(d) === k ? d : null;
  }
  // today를 포함해 최근 n일의 키 (오래된 날 → 오늘)
  function rangeKeys(n, today) {
    const t = today || new Date();
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(dateKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i)));
    return out;
  }

  function pickLocal(deck, rng) {
    rng = rng || Math.random;
    const card = deck[Math.floor(rng() * deck.length)];
    return { card, reversed: rng() < 0.5 };
  }

  // 외부 API 호출(최대 1회). 실패/불일치 시 throw
  async function fetchApiCard(deck, fetchFn, timeoutMs) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs || 5000) : null;
    try {
      const res = await fetchFn(API_URL, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const short = data && data.cards && data.cards[0] && data.cards[0].name_short;
      const card = deck.find((c) => c.apiShort === short);
      if (!card) throw new Error('알 수 없는 카드: ' + short);
      return card;
    } finally { if (timer) clearTimeout(timer); }
  }

  // 뽑기 1회 = API 최대 1회. 실패하면 로컬 덱으로 추첨. 정/역방향은 API가 주지 않으므로 항상 로컬에서 결정.
  async function drawCard(deck, opts) {
    opts = opts || {};
    const rng = opts.rng || Math.random;
    let card = null, source = 'local';
    if (opts.fetchFn) {
      try { card = await fetchApiCard(deck, opts.fetchFn, opts.timeoutMs); source = 'api'; } catch (e) { card = null; }
    }
    if (!card) card = pickLocal(deck, rng).card;
    return { cardId: card.id, reversed: rng() < 0.5, source };
  }

  function loadRecords(storage) {
    try {
      const obj = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
      return sanitize(obj);
    } catch (e) { return {}; }
  }
  function sanitize(obj) {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (const k of Object.keys(obj)) {
      const r = obj[k];
      if (parseKey(k) && r && typeof r.cardId === 'string' && typeof r.reversed === 'boolean') {
        out[k] = { cardId: r.cardId, reversed: r.reversed, source: r.source === 'api' ? 'api' : 'local', drawnAt: r.drawnAt || null };
      }
    }
    return out;
  }
  // 하루 1회만 저장. 이미 있으면 기존 기록을 돌려주고 저장하지 않는다.
  function saveOnce(storage, key, rec) {
    const all = loadRecords(storage);
    if (all[key]) return { saved: false, record: all[key] };
    all[key] = { ...rec, drawnAt: rec.drawnAt || new Date().toISOString() };
    storage.setItem(STORAGE_KEY, JSON.stringify(all));
    return { saved: true, record: all[key] };
  }
  // 가져오기: 'merge'는 기존 날짜를 보존, 'replace'는 덮어쓰기
  function mergeImport(existing, imported, mode) {
    const clean = sanitize(imported && imported.records ? imported.records : imported);
    const out = mode === 'replace' ? {} : { ...existing };
    let added = 0;
    for (const k of Object.keys(clean)) { if (!out[k]) added++; if (mode === 'replace' || !out[k]) out[k] = clean[k]; }
    return { records: out, added, total: Object.keys(clean).length };
  }

  function aggregate(records, keys, deckById) {
    const res = { totalDays: keys.length, recorded: 0, byCategory: { major: 0, court: 0, minor: 0 },
      bySuit: { wands: 0, cups: 0, swords: 0, pentacles: 0 }, orient: { up: 0, rev: 0 }, top: [] };
    const counts = {};
    for (const k of keys) {
      const r = records[k]; const c = r && deckById[r.cardId];
      if (!c) continue;
      res.recorded++;
      res.byCategory[c.category]++;
      if (c.suit) res.bySuit[c.suit]++;
      res.orient[r.reversed ? 'rev' : 'up']++;
      counts[c.id] = (counts[c.id] || 0) + 1;
    }
    res.top = Object.keys(counts).map((id) => ({ id, count: counts[id] }))
      .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1)).slice(0, 5);
    return res;
  }

  return { API_URL, STORAGE_KEY, PERIODS, dateKey, parseKey, rangeKeys, pickLocal, fetchApiCard, drawCard,
    loadRecords, saveOnce, mergeImport, aggregate, sanitize };
});
