(function () {
  const L = window.TarotLib;
  const $ = (id) => document.getElementById(id);
  const CAT = { major: '메이저 아르카나', court: '인물 카드', minor: '마이너 카드' };
  const SUIT = { wands: '완드', cups: '컵', swords: '소드', pentacles: '펜타클' };
  let deck = [], byId = {};

  async function loadDeck() {
    const res = await fetch('data/tarot-deck.json');
    deck = (await res.json()).cards;
    byId = Object.fromEntries(deck.map((c) => [c.id, c]));
  }

  function catLabel(c) { return c.category === 'major' ? CAT.major : CAT[c.category] + ' · ' + SUIT[c.suit]; }

  function renderCard(rec) {
    const c = byId[rec.cardId], o = rec.reversed ? 'rev' : 'up';
    $('draw-area').hidden = true; $('result').hidden = false;
    const img = $('card-img'); img.src = c.image; img.alt = c.nameKo; img.className = rec.reversed ? 'rev' : '';
    $('badge-cat').textContent = catLabel(c);
    $('badge-orient').textContent = rec.reversed ? '역위치' : '정위치';
    $('card-name').textContent = c.nameKo;
    $('card-en').textContent = c.nameEn;
    $('card-kw').textContent = c.keywords[o].map((k) => '#' + k).join(' ');
    $('card-meaning').textContent = c.meaning[o];
    $('g-morning').textContent = c.guide[o].morning;
    $('g-caution').textContent = c.guide[o].caution;
    $('g-lucky').textContent = c.guide[o].lucky;
    $('source-note').textContent = rec.source === 'api' ? '무료 타로 API에서 뽑은 카드입니다.' : '오프라인 추첨(저장소 내 덱)으로 뽑은 카드입니다.';
  }

  async function initHome() {
    const key = L.dateKey();
    $('today-label').textContent = key.replace(/-/g, '. ') + '.';
    const show = () => {
      const rec = L.loadRecords(localStorage)[key];
      if (rec && byId[rec.cardId]) renderCard(rec); else { $('result').hidden = true; $('draw-area').hidden = false; }
    };
    show();
    $('draw-btn').addEventListener('click', async () => {
      const btn = $('draw-btn'); btn.disabled = true; $('draw-status').textContent = '카드를 섞는 중…';
      const k = L.dateKey();
      if (L.loadRecords(localStorage)[k]) { show(); return; }
      const r = await L.drawCard(deck, { fetchFn: (u, o) => fetch(u, o) }); // 클릭당 API 최대 1회
      L.saveOnce(localStorage, k, r);
      btn.disabled = false; $('draw-status').textContent = '';
      show();
    });
    $('export-btn').addEventListener('click', () => {
      const data = { app: 'daily-tarot', version: 1, exportedAt: new Date().toISOString(), records: L.loadRecords(localStorage) };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      a.download = 'tarot-records-' + L.dateKey() + '.json'; a.click(); URL.revokeObjectURL(a.href);
      $('io-status').textContent = Object.keys(data.records).length + '일치 기록을 내보냈습니다.';
    });
    $('import-file').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const m = L.mergeImport(L.loadRecords(localStorage), JSON.parse(await f.text()), 'merge');
        if (!m.total) throw new Error('유효한 기록이 없습니다');
        localStorage.setItem(L.STORAGE_KEY, JSON.stringify(m.records));
        $('io-status').textContent = `가져오기 완료: 새 기록 ${m.added}일 추가 (같은 날짜는 기존 기록 유지).`;
        show();
      } catch (err) { $('io-status').textContent = '가져오기 실패: 올바른 기록 파일이 아닙니다.'; }
      e.target.value = '';
    });
  }

  function bar(label, n, total, extra) {
    const pct = total ? Math.round((n / total) * 100) : 0;
    return `<div class="bar"><span class="lbl">${label}</span><span class="track"><span class="fill" style="width:${pct}%"></span></span><span class="val">${n}장 · ${pct}%</span></div>`;
  }

  function initHistory() {
    const records = L.loadRecords(localStorage);
    let sel = null;
    function render(p) {
      document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.p === p)));
      const keys = L.rangeKeys(L.PERIODS[p]);
      const a = L.aggregate(records, keys, byId);
      $('range-label').textContent = `${keys[0]} ~ ${keys[keys.length - 1]} (${keys.length}일)`;
      $('days-summary').textContent = `${a.totalDays}일 중 ${a.recorded}일 기록`;
      $('empty-msg').hidden = a.recorded >= 3 ? true : false;
      if (a.recorded < 3) $('empty-msg').hidden = false;
      $('cat-bars').innerHTML = Object.keys(CAT).map((k) => bar(CAT[k].replace(' 아르카나', ''), a.byCategory[k], a.recorded)).join('');
      $('suit-bars').innerHTML = Object.keys(SUIT).map((k) => bar(SUIT[k], a.bySuit[k], a.recorded)).join('');
      $('orient-bars').innerHTML = bar('정위치', a.orient.up, a.recorded) + bar('역위치', a.orient.rev, a.recorded);
      $('top-list').innerHTML = a.top.length ? a.top.map((t) => `<li>${byId[t.id].nameKo} <span class="muted">· ${t.count}회</span></li>`).join('') : '<li class="muted">아직 없음</li>';
      $('timeline').innerHTML = keys.map((k) => {
        const r = records[k], c = r && byId[r.cardId];
        const day = +k.slice(8);
        return `<button class="cell ${c ? 'c-' + c.category : ''}" data-k="${k}" aria-label="${k} ${c ? c.nameKo + (r.reversed ? ' 역위치' : ' 정위치') : '기록 없음'}">${c && r.reversed ? '▾' : (day === 1 || keys.length <= 31 ? day : '')}</button>`;
      }).join('');
      $('cell-detail').textContent = '칸을 누르면 그날의 카드를 볼 수 있어요.';
    }
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => render(b.dataset.p)));
    $('timeline').addEventListener('click', (e) => {
      const b = e.target.closest('.cell'); if (!b) return;
      document.querySelectorAll('.cell.sel').forEach((x) => x.classList.remove('sel')); b.classList.add('sel');
      const r = records[b.dataset.k], c = r && byId[r.cardId];
      $('cell-detail').textContent = c ? `${b.dataset.k} · ${c.nameKo} (${r.reversed ? '역위치' : '정위치'}) — ${c.keywords[r.reversed ? 'rev' : 'up'].join(', ')}` : `${b.dataset.k} · 기록 없음`;
    });
    render('1m');
  }

  loadDeck().then(() => (document.body.dataset.page === 'home' ? initHome() : initHistory()))
    .catch((e) => { document.querySelector('main').insertAdjacentHTML('afterbegin', '<p class="card-box">덱 데이터를 불러오지 못했습니다. 로컬 서버(예: npx serve)로 열어 주세요.</p>'); console.error(e); });
})();
