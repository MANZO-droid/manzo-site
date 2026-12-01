const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 회귀 대상: /api/market-scope 기본 응답에서 과거 리포트 본문(items/articles)을 뺐으므로
// index.html은 과거 리포트를 클릭했을 때만 ?date= 로 그 날 하루치를 지연 조회해야 한다.
// (본문 없이 목록만 그리거나, 클릭해도 빈 표가 뜨면 회귀)
const HTML_PATH = path.join(__dirname, '..', 'index.html');
const START = '// ---------- Market Scope ----------';

function loadScript() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const start = html.indexOf(START);
  assert.notEqual(start, -1, 'index.html에서 Market Scope 스크립트를 찾지 못했다');
  const end = html.indexOf('</script>', start);
  assert.notEqual(end, -1, 'Market Scope 스크립트의 끝을 찾지 못했다');
  return html.slice(start, end);
}

function makeEl(state, id) {
  let text = '';
  let html = '';
  const el = {
    id,
    style: { display: '' },
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); },
    },
    onclick: null,
    scrollIntoView() {},
  };
  Object.defineProperty(el, 'textContent', {
    get() { return text; },
    set(v) { text = String(v); state.textWrites.push(id); },
  });
  Object.defineProperty(el, 'innerHTML', {
    get() { return html; },
    set(v) { html = String(v); state.htmlWrites.push(id); },
  });
  return el;
}

// 기본 응답: 오늘(current)은 본문 포함, 과거(history)는 메타만.
const TODAY = {
  report_date: '2026-11-17',
  range_label: '2026-11-17 05:00 ~ 07:00',
  message_count: 100,
  channel_count: 13,
  updated_at: '2026-11-17T07:00:00+00:00',
  items: [{ name: 'A종목', rank: 1, type: '종목', mention: 9, channel: 3, score: 99, articles: [] }],
};
const LIST_BODY = {
  current: TODAY,
  history: [
    { report_date: '2026-11-13', range_label: '2026-11-13 05:00 ~ 07:00', message_count: 200, channel_count: 13, updated_at: null },
    { report_date: '2026-11-12', range_label: '2026-11-12 05:00 ~ 07:00', message_count: 210, channel_count: 13, updated_at: null },
  ],
};
const FULL = {
  '2026-11-13': {
    report_date: '2026-11-13',
    range_label: '2026-11-13 05:00 ~ 07:00',
    message_count: 200,
    channel_count: 13,
    items: [
      { name: '과거종목', rank: 1, type: '종목', mention: 7, channel: 3, score: 88, articles: [{ url: 'u', title: 't', summary: 's' }] },
    ],
  },
};

function boot({ failDate = false } = {}) {
  const state = {
    textWrites: [],
    htmlWrites: [],
    fetchUrls: [],
    body: LIST_BODY,
    reports: FULL,
    failDate,
    hidden: false,
    listeners: {},
  };
  const els = new Map();
  const document = {
    get hidden() { return state.hidden; },
    set hidden(v) { state.hidden = Boolean(v); },
    getElementById(id) {
      if (!els.has(id)) els.set(id, makeEl(state, id));
      return els.get(id);
    },
    addEventListener(type, fn) { state.listeners[type] = fn; },
  };
  const sandbox = {
    document,
    console,
    fetch: async (url) => {
      const u = String(url);
      state.fetchUrls.push(u);
      if (u.includes('?date=')) {
        if (state.failDate) return { ok: false, status: 500, json: async () => ({}) };
        const d = decodeURIComponent(u.split('?date=')[1]);
        return { ok: true, status: 200, json: async () => ({ report: state.reports[d] }) };
      }
      return { ok: true, status: 200, json: async () => state.body };
    },
    setInterval: () => 1,
  };
  sandbox.window = {};
  sandbox.window.document = document;
  vm.createContext(sandbox);
  vm.runInContext(loadScript(), sandbox);

  return {
    state,
    win: sandbox.window,
    el: (id) => document.getElementById(id),
    async settle() {
      for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
    },
    dateFetches: () => state.fetchUrls.filter((u) => u.includes('?date=')),
  };
}

test('목록에는 본문 없이도 과거 리포트 버튼이 그려진다', async () => {
  const app = boot();
  await app.settle();

  const list = app.el('ms-history-list').innerHTML;
  assert.ok(list.includes('2026-11-13'), '과거 날짜 버튼이 있어야 한다');
  assert.ok(list.includes('2026-11-12'));
  assert.ok(list.includes('openHistoryModal'), '버튼은 클릭 핸들러를 달아야 한다');
  assert.equal(app.dateFetches().length, 0, '목록을 그릴 때 본문을 미리 받으면 안 된다');
});

test('과거 리포트를 클릭하면 그 날짜 하루치만 지연 조회해 표를 그린다', async () => {
  const app = boot();
  await app.settle();

  app.win.openHistoryModal('2026-11-13');
  await app.settle();

  const fetches = app.dateFetches();
  assert.equal(fetches.length, 1, '클릭 시 하루치를 한 번만 받는다');
  assert.ok(fetches[0].includes('/api/market-scope?date=2026-11-13'), fetches[0]);

  const tbody = app.el('hist-modal-tbody').innerHTML;
  assert.ok(tbody.includes('과거종목'), '받아 온 본문으로 표를 그려야 한다');
  assert.equal(app.el('hist-modal-date').textContent, '2026-11-13');
  assert.equal(app.el('hist-modal-msg').textContent, '200개');
  assert.ok(app.el('histModal').classList.contains('open'));

  // 기사 모달이 쓸 기사 목록도 함께 채워져야 한다.
  assert.equal(app.win._msArticleStore['과거종목'][0].title, 't');
});

test('한 번 받은 날짜는 다시 요청하지 않고, 다른 날짜는 따로 받는다', async () => {
  const app = boot();
  await app.settle();

  app.win.openHistoryModal('2026-11-13');
  await app.settle();
  app.win.openHistoryModal('2026-11-13');
  await app.settle();
  assert.equal(app.dateFetches().length, 1, '같은 날짜를 다시 열면 캐시를 쓴다');

  app.win.openHistoryModal('2026-11-12');
  await app.settle();
  assert.equal(app.dateFetches().length, 2, '다른 날짜는 그 날짜로 한 번 더 받는다');
});

test('지연 조회가 실패하면 표에 안내를 남기고, 다시 누르면 재시도한다', async () => {
  const app = boot({ failDate: true });
  await app.settle();

  app.win.openHistoryModal('2026-11-13');
  await app.settle();
  assert.match(app.el('hist-modal-tbody').innerHTML, /불러오지 못했습니다/);

  app.state.failDate = false;
  app.win.openHistoryModal('2026-11-13');
  await app.settle();
  assert.ok(app.el('hist-modal-tbody').innerHTML.includes('과거종목'), '재시도로 복구되어야 한다');
  assert.equal(app.dateFetches().length, 2);
});
