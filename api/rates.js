// [읽기 전용] 예금·적금·발행어음 금리
// GET /api/rates?group=bank | savingsbank  → 금융감독원 "금융상품한눈에" 실시간 조회
// GET /api/rates?group=notes               → Supabase issued_note_rates (증권사 발행어음)
// 금감원 약관이 저장을 금지하므로 예·적금 응답은 캐시하지 않는다(no-store).

const { bankLink, noteLink } = require('../lib/product-links.js');

const SUPABASE_URL = 'https://nxvpipgvcrfkujbvjjak.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im54dnBpcGd2Y3Jma3VqYnZqamFrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1MTA5NTAsImV4cCI6MjA5ODA4Njk1MH0.QXJs2t980WJ_tiXFsFFUWubftHb30r5IpoA1-09qBPk';

const FSS_BASE = 'https://finlife.fss.or.kr/finlifeapi/';
const SECTORS = { bank: '020000', savingsbank: '030300' };
const SERVICES = [
  { kind: '예금', path: 'depositProductsSearch' },
  { kind: '적금', path: 'savingProductsSearch' },
];
const MAX_PAGES = 10;

// 금감원은 법인명으로 주므로 은행연합회에서 쓰는 익숙한 이름으로 바꾼다
const BANK_NAMES = {
  한국스탠다드차타드은행: 'SC제일은행',
  아이엠뱅크: 'iM뱅크',
  중소기업은행: 'IBK기업은행',
  국민은행: 'KB국민은행',
  농협은행: 'NH농협은행',
  수협은행: 'Sh수협은행',
  부산은행: 'BNK부산은행',
  경남은행: 'BNK경남은행',
};
const companyName = (name) => {
  const short = String(name || '').replace(/주식회사|\(주\)/g, '').trim();
  return BANK_NAMES[short] || short;
};

const toRate = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

async function fetchPage(path, sector, page, key) {
  const qs = new URLSearchParams({ auth: key, topFinGrpNo: sector, pageNo: String(page) });
  let r;
  try {
    r = await fetch(`${FSS_BASE}${path}.json?${qs}`, { signal: AbortSignal.timeout(8000) });
  } catch (e) {
    throw new Error('금융감독원 서버에 연결하지 못했습니다'); // 주소에 인증키가 있어 원래 오류는 내보내지 않는다
  }
  if (!r.ok) throw new Error('금융감독원 응답 오류 ' + r.status);
  const body = await r.json().catch(() => null);
  const result = body && body.result;
  if (!result) throw new Error('금융감독원 응답 형식 오류');
  if (result.err_cd !== '000') throw new Error('금융감독원 오류 코드 ' + result.err_cd);
  return result;
}

function toItems(kind, group, result) {
  const keyOf = (o) => [o.dcls_month, o.fin_co_no, o.fin_prdt_cd].join('|');
  const products = new Map((result.baseList || []).map((b) => [keyOf(b), b]));
  const items = [];
  for (const o of result.optionList || []) {
    const b = products.get(keyOf(o));
    const months = Number(o.save_trm);
    if (!b || !months) continue;
    const base = toRate(o.intr_rate);
    items.push({
      kind,
      group,
      company: companyName(b.kor_co_nm),
      product: b.fin_prdt_nm,
      type: [o.rsrv_type_nm, o.intr_rate_type_nm].filter(Boolean).join(' · '),
      termLabel: months + '개월',
      months,
      rate: base,
      maxRate: toRate(o.intr_rate2) ?? base,
      condition: b.spcl_cnd || '',
      joinWay: b.join_way || '',
      joinMember: b.join_member || '',
      restricted: b.join_deny === '2' || b.join_deny === '3',
      baseMonth: b.dcls_month || '',
      ...bankLink(group, companyName(b.kor_co_nm), b.fin_prdt_nm, kind),
    });
  }
  return items;
}

async function loadService(service, group, key) {
  const sector = SECTORS[group];
  const first = await fetchPage(service.path, sector, 1, key);
  const last = Math.min(Number(first.max_page_no) || 1, MAX_PAGES);
  const rest = await Promise.all(
    Array.from({ length: last - 1 }, (_, i) => fetchPage(service.path, sector, i + 2, key))
  );
  // 상품과 금리가 다른 페이지로 나뉘어도 이어지도록 모두 모은 뒤 짝을 맞춘다
  const pages = [first, ...rest];
  return toItems(service.kind, group, {
    baseList: pages.flatMap((p) => p.baseList || []),
    optionList: pages.flatMap((p) => p.optionList || []),
  });
}

async function loadNotes() {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/issued_note_rates?select=*`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('발행어음 금리 조회 실패 ' + r.status);
  const rows = (await r.json()).filter((n) => n.sale_status !== '종료');
  return rows.map((n) => ({
    kind: '발행어음',
    special: n.product_type === '특판',
    group: 'notes',
    company: n.company,
    product: n.product_type + ' 발행어음',
    type: n.product_type,
    termLabel: n.term_label,
    months: n.compare_months,
    rate: n.product_type === '특판' ? null : toRate(n.rate), // 특판은 조건을 채워야 받으므로 최고금리로만 낸다
    maxRate: toRate(n.rate),
    baseDate: n.base_date,
    checkedAt: n.checked_at,
    ...noteLink(n.company, n.source_url),
    note: n.note || '',
    target: n.target || '',
    limitText: n.limit_text || '',
    periodText: n.period_text || '',
    saleStatus: n.sale_status || '',
  }));
}

module.exports = async (req, res) => {
  const group = (req.query && req.query.group) || '';
  res.setHeader('Cache-Control', 'no-store');

  if (group === 'notes') {
    try {
      const items = await loadNotes();
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
      return res.json({ items, errors: [] });
    } catch (e) {
      return res.status(502).json({ error: '발행어음 금리를 불러오지 못했습니다' });
    }
  }

  if (!Object.hasOwn(SECTORS, group)) return res.status(400).json({ error: 'group 값이 올바르지 않습니다' });
  const key = process.env.FSS_FINLIFE_KEY;
  if (!key) return res.status(503).json({ error: '금융감독원 인증키가 아직 등록되지 않았습니다' });

  const results = await Promise.allSettled(SERVICES.map((s) => loadService(s, group, key)));
  const items = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
  const errors = results.flatMap((r, i) => (r.status === 'rejected' ? [`${SERVICES[i].kind}: ${r.reason.message}`] : []));
  if (errors.length === SERVICES.length) return res.status(502).json({ error: errors.join(' / ') });
  return res.json({ items, errors });
};
