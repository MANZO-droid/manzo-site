const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/market-scope.js');

// 응답 객체 대역(res) — 핸들러가 쓰는 setHeader/status/json만 흉내낸다.
function fakeRes() {
  const headers = {};
  return {
    headers,
    statusCode: 200,
    body: null,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

// Supabase 응답 대역 — rows를 그대로 돌려준다.
//  - report_date=eq.YYYY-MM-DD : 그 날짜 행만
//  - select=report_date,range_label... (history 메타 전용 질의) : 메타 필드만 + report_date=lt.X 필터
//  - limit=n : 앞에서 n행
function stubFetch(rows, { ok = true } = {}) {
  global.fetch = async (url) => {
    const u = String(url);
    let out = rows.slice();
    const lt = /report_date=lt\.(\d{4}-\d{2}-\d{2})/.exec(u);
    const eq = /report_date=eq\.(\d{4}-\d{2}-\d{2})/.exec(u);
    if (lt) out = out.filter((r) => r.report_date < lt[1]);
    if (eq) out = out.filter((r) => r.report_date === eq[1]);
    out.sort((a, b) => (a.report_date < b.report_date ? 1 : -1));
    if (u.includes('select=report_date,range_label')) {
      out = out.map((r) => ({
        report_date: r.report_date,
        range_label: r.range_label,
        message_count: r.message_count,
        channel_count: r.channel_count,
        updated_at: r.updated_at,
      }));
    }
    const lim = /limit=(\d+)/.exec(u);
    if (lim) out = out.slice(0, Number(lim[1]));
    return {
      ok,
      status: ok ? 200 : 500,
      json: async () => out,
      text: async () => JSON.stringify(out),
    };
  };
}

// 파이프라인이 실제로 넣는 모양의 행 하나: 기사에 full_text(원문)가 들어 있다.
function makeRow(date, { itemCount = 2, articleCount = 3, fullTextLen = 700 } = {}) {
  const items = [];
  for (let i = 1; i <= itemCount; i++) {
    const articles = [];
    for (let j = 0; j < articleCount; j++) {
      articles.push({
        url: `https://t.me/ch/${date}/${i}/${j}`,
        title: `${date} 기사 ${i}-${j}`,
        summary: '요약 '.repeat(60),
        full_text: '원문 '.repeat(Math.ceil(fullTextLen / 3)),
      });
    }
    items.push({
      name: `종목${i}`,
      rank: i,
      type: '종목',
      score: 100 - i,
      channel: 3,
      mention: 10 - i,
      articles,
    });
  }
  return {
    report_date: date,
    range_label: `${date} 05:00 ~ 07:00`,
    message_count: 200,
    channel_count: 13,
    items,
  };
}

test('current는 최신 날짜, history는 나머지(날짜 내림차순 그대로)', async () => {
  stubFetch([makeRow('2026-11-16'), makeRow('2026-11-13'), makeRow('2026-11-12')]);
  const res = fakeRes();
  await handler({}, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.current.report_date, '2026-11-16');
  assert.deepEqual(
    res.body.history.map((h) => h.report_date),
    ['2026-11-13', '2026-11-12']
  );
});

test('응답에 기사 원문(full_text)이 실리지 않는다', async () => {
  stubFetch([makeRow('2026-11-16'), makeRow('2026-11-13')]);
  const res = fakeRes();
  await handler({}, res);

  const json = JSON.stringify(res.body);
  assert.ok(!json.includes('full_text'), 'full_text 필드가 응답에 남아 있으면 안 된다');
  for (const item of res.body.current.items) {
    for (const article of item.articles) {
      assert.deepEqual(Object.keys(article).sort(), ['summary', 'title', 'url']);
    }
  }
});

test('history에는 목록 메타만 싣고 본문(items/articles)은 빼다', async () => {
  stubFetch([makeRow('2026-11-16'), makeRow('2026-11-13'), makeRow('2026-11-12')]);
  const res = fakeRes();
  await handler({}, res);

  for (const h of res.body.history) {
    assert.deepEqual(Object.keys(h).sort(), [
      'channel_count',
      'message_count',
      'range_label',
      'report_date',
      'updated_at',
    ]);
    assert.equal(h.items, undefined, 'history에 items 본문이 실리면 응답이 다시 2.7MB대가 된다');
  }
  // 목록 버튼·머리말이 쓰는 값은 남아 있어야 한다.
  assert.equal(res.body.history[0].range_label, '2026-11-13 05:00 ~ 07:00');
  assert.equal(res.body.history[0].message_count, 200);
  assert.equal(res.body.history[0].channel_count, 13);
});

test('?date=YYYY-MM-DD 로 그 날 하루 본문만 돌려준다', async () => {
  const rows = [makeRow('2026-11-16'), makeRow('2026-11-13')];
  stubFetch(rows);
  const res = fakeRes();
  await handler({ query: { date: '2026-11-13' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.report.report_date, '2026-11-13');
  assert.equal(res.body.report.items.length, 2);
  assert.equal(res.body.report.items[0].name, '종목1');
  assert.equal(res.body.report.items[0].articles.length, 3);
  assert.equal(res.body.current, undefined, '단건 모드에서는 current를 하지 않는다');
});

test('?date= 는 형식이 틀리면 400, 없는 날짜면 404', async () => {
  stubFetch([makeRow('2026-11-16')]);
  const bad = fakeRes();
  await handler({ query: { date: '2026-11-31x' } }, bad);
  assert.equal(bad.statusCode, 400);

  stubFetch([]);
  const missing = fakeRes();
  await handler({ query: { date: '2026-01-01' } }, missing);
  assert.equal(missing.statusCode, 404);
  assert.ok(missing.body.error);
});

test('UI가 쓰는 값은 그대로 남는다 (current 요약값·표 필드·기사 링크)', async () => {
  const row = makeRow('2026-11-16');
  row.items[0].articles[0].full_text = '원문'.repeat(100);
  stubFetch([row]);
  const res = fakeRes();
  await handler({}, res);

  const cur = res.body.current;
  assert.equal(cur.range_label, '2026-11-16 05:00 ~ 07:00');
  assert.equal(cur.message_count, 200);
  assert.equal(cur.channel_count, 13);

  const item = cur.items[0];
  assert.equal(item.name, '종목1');
  assert.equal(item.rank, 1);
  assert.equal(item.type, '종목');
  assert.equal(item.score, 99);
  assert.equal(item.channel, 3);
  assert.equal(item.mention, 9);

  const article = item.articles[0];
  assert.equal(article.url, row.items[0].articles[0].url);
  assert.equal(article.title, row.items[0].articles[0].title);
  assert.equal(article.summary, row.items[0].articles[0].summary);
});

test('같은 날짜 upsert를 프론트가 알아챌 수 있게 updated_at을 그대로 보낸다', async () => {
  const row = makeRow('2026-11-17');
  row.updated_at = '2026-11-17T09:30:00+00:00';
  const older = makeRow('2026-11-16');
  older.updated_at = '2026-11-16T07:05:00+00:00';
  stubFetch([row, older]);
  const res = fakeRes();
  await handler({}, res);

  assert.equal(res.body.current.updated_at, '2026-11-17T09:30:00+00:00');
  assert.equal(res.body.history[0].updated_at, '2026-11-16T07:05:00+00:00');
});

test('updated_at이 없는 행은 null로 보낸다 (프론트가 내용으로 대신 판단)', async () => {
  stubFetch([makeRow('2026-11-17')]);
  const res = fakeRes();
  await handler({}, res);

  assert.equal(res.body.current.updated_at, null);
});

test('기사 모음이 없는 항목도 빈 배열로 안전하게 처리한다', async () => {
  const row = makeRow('2026-11-16');
  delete row.items[0].articles;
  stubFetch([row]);
  const res = fakeRes();
  await handler({}, res);

  assert.deepEqual(res.body.current.items[0].articles, []);
  assert.equal(res.body.current.items[0].name, '종목1');
});

test('CDN 캐시 헤더(3시간)와 브라우저 캐시(5분)를 함께 내린다', async () => {
  stubFetch([makeRow('2026-11-16')]);
  const res = fakeRes();
  await handler({}, res);

  const cc = res.headers['cache-control'];
  assert.match(cc, /s-maxage=10800/);
  assert.match(cc, /max-age=300(?!\d)/);
  assert.match(cc, /stale-while-revalidate=\d+/);
  assert.equal(res.headers['access-control-allow-origin'], '*');
});

test('데이터가 없으면 빈 current/history를 돌려준다', async () => {
  stubFetch([]);
  const res = fakeRes();
  await handler({}, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { current: {}, history: [] });
});

test('Supabase 조회 실패는 500과 함께 그대로 알린다', async () => {
  stubFetch([], { ok: false });
  const res = fakeRes();
  await handler({}, res);

  assert.equal(res.statusCode, 500);
  assert.ok(res.body.error);
});

test('실제 규모(30일치·기사 원문 포함)에서 응답이 10MB 한도에 여유 있게 들어온다', async () => {
  // 하루 = 15개 항목 × 기사 13건, 30일치. 원문 700자/건은 실측 평균과 비슷한 수준.
  const rows = [];
  for (let d = 30; d >= 1; d--) {
    rows.push(makeRow(`2026-10-${String(d).padStart(2, '0')}`, { itemCount: 15, articleCount: 13 }));
  }

  // 축소 전(원문 포함) 크기
  stubFetch(rows);
  const before = fakeRes();
  // 핸들러를 거치지 않은 원본 응답 크기 — 같은 행을 그대로 직렬화
  const beforeBytes = Buffer.byteLength(JSON.stringify(rows), 'utf8');

  // 축소 후(현재 핸들러) 크기
  await handler({}, before);
  const afterBytes = Buffer.byteLength(JSON.stringify(before.body), 'utf8');

  assert.ok(afterBytes < 10 * 1024 * 1024, `응답이 10MB 미만이어야 한다 (현재 ${afterBytes})`);
  assert.ok(afterBytes < beforeBytes / 2, '원문 제거로 절반 이상 줄어야 한다');
});

test('과거 본문을 빼면 기본 응답이 전체(30일)의 10% 아래로 줄어든다', async () => {
  // 실측: 30일 전체 응답이 2.79MB였고, 그중 하루치(current)만 본문으로 남는다.
  const rows = [];
  for (let d = 30; d >= 1; d--) {
    rows.push(makeRow(`2026-10-${String(d).padStart(2, '0')}`, { itemCount: 15, articleCount: 13 }));
  }
  stubFetch(rows);
  const res = fakeRes();
  await handler({}, res);

  const fullBytes = Buffer.byteLength(JSON.stringify(res.body.current), 'utf8');
  const bodyBytes = Buffer.byteLength(JSON.stringify(res.body), 'utf8');
  assert.ok(bodyBytes < fullBytes * 1.2, `기본 응답이 하루치 + 메타 수준이어야 한다 (${bodyBytes} vs ${fullBytes})`);
  assert.ok(bodyBytes < 200 * 1024, `기본 응답이 200KB 미만이어야 한다 (현재 ${bodyBytes})`);
});
