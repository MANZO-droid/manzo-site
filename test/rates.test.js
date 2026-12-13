const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/rates.js');
const news = require('../api/news.js');

function fakeRes() {
  return {
    headers: {}, statusCode: 200, body: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}
const reply = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });
async function call(query, fetchStub, key = 'SECRET') {
  const original = global.fetch;
  if (key) process.env.FSS_FINLIFE_KEY = key; else delete process.env.FSS_FINLIFE_KEY;
  global.fetch = fetchStub;
  const res = fakeRes();
  try { await handler({ query }, res); } finally { global.fetch = original; delete process.env.FSS_FINLIFE_KEY; }
  return res;
}
const base = (cd) => ({ dcls_month: '202612', fin_co_no: '1', fin_prdt_cd: cd, kor_co_nm: '테스트은행', fin_prdt_nm: '상품' + cd, join_deny: '1' });
const option = (cd, rate, rate2) => ({ dcls_month: '202612', fin_co_no: '1', fin_prdt_cd: cd, save_trm: '12', intr_rate_type_nm: '단리', intr_rate: rate, intr_rate2: rate2 });
const ok = (extra) => reply({ result: { err_cd: '000', max_page_no: 1, baseList: [], optionList: [], ...extra } });

test('여러 페이지를 모두 읽고 상품과 금리를 짝짓는다', async () => {
  const res = await call({ group: 'bank' }, async (u) => {
    const url = new URL(u);
    assert.equal(url.searchParams.get('topFinGrpNo'), '020000');
    if (url.pathname.includes('saving')) return ok();
    return url.searchParams.get('pageNo') === '1'
      ? ok({ max_page_no: 2, baseList: [base('A')], optionList: [option('A', 2.5, 3.1), option('B', null, null)] })
      : ok({ max_page_no: 2, baseList: [base('B')] });
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.deepEqual(res.body.items.map((i) => [i.product, i.rate, i.maxRate]), [['상품A', 2.5, 3.1], ['상품B', null, null]]);
});

test('법인명을 익숙한 은행 이름으로 바꾼다', async () => {
  const named = (cd, n) => ({ ...base(cd), kor_co_nm: n });
  const res = await call({ group: 'bank' }, async (u) => u.includes('saving') ? ok() : ok({
    baseList: [named('A', '농협은행주식회사'), named('B', '주식회사 하나은행'), named('C', '한국스탠다드차타드은행')],
    optionList: ['A', 'B', 'C'].map((c) => option(c, 3, 3)),
  }));
  assert.deepEqual(res.body.items.map((i) => i.company), ['NH농협은행', '하나은행', 'SC제일은행']);
});

test('한쪽만 실패하면 나머지는 보여주고 오류를 알린다', async () => {
  const res = await call({ group: 'savingsbank' }, async (u) =>
    u.includes('saving') ? reply({ result: { err_cd: '020' } }) : ok({ baseList: [base('A')], optionList: [option('A', 3, 3)] }));
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.items.length, 1);
  assert.match(res.body.errors[0], /적금.*020/);
});

test('연결 오류에 인증키가 노출되지 않는다', async () => {
  const res = await call({ group: 'bank' }, async (u) => { throw new Error('fail ' + u); });
  assert.equal(res.statusCode, 502);
  assert.ok(!JSON.stringify(res.body).includes('SECRET'));
});

test('인증키가 없거나 group이 잘못되면 외부에 요청하지 않는다', async () => {
  const never = async () => assert.fail('요청하면 안 됨');
  assert.equal((await call({ group: 'bank' }, never, null)).statusCode, 503);
  assert.equal((await call({ group: 'toString' }, never)).statusCode, 400);
});

test('발행어음은 미확인 금리를 0이 아니라 null로 돌려준다', async () => {
  const row = { company: 'A증권', product_type: '약정형', term_label: '365일', compare_months: 12, checked_at: '2026-12-13', source_url: 'https://a.test' };
  const res = await call({ group: 'notes' }, async () => reply([{ ...row, rate: null }, { ...row, rate: '4.15' }]), null);
  assert.deepEqual(res.body.items.map((i) => i.rate), [null, 4.15]);
});

test('특판은 최고금리로만 내고 종료된 특판은 뺀다', async () => {
  const row = { company: 'A증권', product_type: '특판', term_label: '1년', compare_months: 12, rate: 5.9, checked_at: '2026-12-13', source_url: 'https://a.test' };
  const res = await call({ group: 'notes' }, async () => reply([{ ...row, sale_status: '판매중' }, { ...row, sale_status: '종료' }]), null);
  assert.deepEqual(res.body.items.map((i) => [i.special, i.rate, i.maxRate]), [[true, null, 5.9]]);
});

test('합쳐진 뉴스 기능은 query가 있으면 네이버 검색으로 넘긴다', async () => {
  const saved = process.env.NAVER_CLIENT_ID;
  delete process.env.NAVER_CLIENT_ID;
  const res = fakeRes();
  await news({ query: { query: '경제' } }, res);
  if (saved) process.env.NAVER_CLIENT_ID = saved;
  assert.equal(res.body.error, 'API key not configured');
});
