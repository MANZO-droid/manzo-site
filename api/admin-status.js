// [관리자 전용] 자동화 파이프라인 현황 — 출처·주기(고정 정보) + 최신 수신 여부·데이터
// 정확성(실시간 조회)을 한 번에 반환한다. GET /api/admin-status
//
// admin-users.js와 동일하게 호출자의 로그인 토큰을 ADMIN_EMAIL과 대조해 검증한 뒤에만
// SUPABASE_SERVICE_ROLE_KEY로 표(daily_gainers/volume_stocks/market_scope_reports/
// repair_log/screener_picks)를 조회한다. "메일 발송 시각"은 다루지 않는다 —
// 구독 이메일이 실제로 저장/발송되는 코드가 아직 없어서 보여줄 데이터 자체가
// 없다(2026-09-16 확인).
//
// repair_log: 리서치자동화 저장소의 scripts/repair_issues.py가 매일 남기는 자동
// 수리 기록. 이 저장소는 다른 표와 동일하게 읽기만 한다(2026-09-29 추가).
//
// screener_picks: "종목추천-자동화" 프로젝트(별도 세션에서 매주 토요일 직접
// Supabase에 upsert, GitHub Actions 아님)가 만드는 개인 스터디용 Top10.
// 다른 파이프라인과 달리 주 1회만 갱신되므로 freshnessStatusWeekly로 별도 판단.

const SUPABASE_URL = 'https://nxvpipgvcrfkujbvjjak.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im54dnBpcGd2Y3Jma3VqYnZqamFrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1MTA5NTAsImV4cCI6MjA5ODA4Njk1MH0.QXJs2t980WJ_tiXFsFFUWubftHb30r5IpoA1-09qBPk';

async function verifyAdmin(req) {
  const auth = req.headers['authorization'] || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) return null;
  const user = await r.json();
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail || !user || !user.email) return null;
  if (user.email.toLowerCase() !== adminEmail.toLowerCase()) return null;
  return user;
}

async function sbSelect(serviceKey, table, query) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!r.ok) throw new Error(`${table} 조회 실패 ${r.status}: ${await r.text()}`);
  return r.json();
}

async function sbRpc(serviceKey, name, body) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${name} 호출 실패 ${r.status}: ${await r.text()}`);
  return r.json();
}

function todayKst() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  const ms = new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z');
  return Math.round(ms / 86400000);
}

// 일간 파이프라인(상승률·거래대금·마켓 스코프)은 거래일마다 갱신되므로 달력 일수가 아니라
// 거래일 수로 센다(2026-10-02 변경). 달력 일수로 세면 월요일 아침이나 연휴 직후에 파이프라인이
// 정상인데도 "지연"이 떴다. 0~1거래일(오늘 수집 전이거나 수집 완료)은 정상, 2~3거래일은 지연
// (한두 번 빠짐), 그 이상은 확인 필요.
function freshnessStatus(tradingDaysSinceLatest) {
  if (tradingDaysSinceLatest === null) return 'error';
  if (tradingDaysSinceLatest <= 1) return 'ok';
  if (tradingDaysSinceLatest <= 3) return 'warn';
  return 'error';
}

// KRX 휴장일. 리서치자동화 저장소의 krx-holidays-2026.json과 같은 목록이다(두 저장소가
// 따로 있어 복사해 둠). 2027년이 되면 이 목록도 같이 갱신해야 한다 — 목록에 없는 해의
// 공휴일은 평일로 세어져 "지연"이 실제보다 일찍 뜰 수 있다.
const KRX_HOLIDAYS = new Set([
  '2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-02', '2026-05-01',
  '2026-05-05', '2026-05-25', '2026-06-03', '2026-06-06', '2026-07-17', '2026-08-15',
  '2026-08-17', '2026-09-24', '2026-09-25', '2026-09-26', '2026-10-03', '2026-10-05',
  '2026-10-09', '2026-12-25', '2026-12-31',
]);

// from 다음 날부터 to까지(to 포함) 중 거래일(평일이면서 휴장일이 아닌 날)의 수.
function tradingDaysBetween(to, from) {
  let count = 0;
  const end = new Date(to + 'T00:00:00Z');
  for (let d = new Date(from + 'T00:00:00Z'); ; ) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d > end) break;
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6 && !KRX_HOLIDAYS.has(d.toISOString().slice(0, 10))) count++;
  }
  return count;
}

// 스크리너 Top10은 매주 토요일 1회만 생성되고, 데이터 기준일은 직전 금요일이다. 달력 일수로
// 판단하면 연휴가 낀 주에 기준일이 며칠 더 뒤처져 오경보가 나므로(2026-10-02 추석 연휴),
// 거래일 수로 센다. 정상 주기에서는 다음 토요일 실행 직전까지 5거래일이 쌓이므로 5일 이하는
// 정상, 여유분 3일(8거래일)까지는 지연으로 본다.
function freshnessStatusWeekly(tradingDaysSinceLatest) {
  if (tradingDaysSinceLatest === null) return 'error';
  if (tradingDaysSinceLatest <= 5) return 'ok';
  if (tradingDaysSinceLatest <= 8) return 'warn';
  return 'error';
}

module.exports = async (req, res) => {
  const admin = await verifyAdmin(req);
  if (!admin) {
    res.status(403).json({ error: '관리자 권한이 없습니다.' });
    return;
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY가 서버에 설정돼 있지 않습니다.' });
    return;
  }

  try {
    const today = todayKst();
    const sevenDaysAgo = new Date(new Date(today + 'T00:00:00Z').getTime() - 6 * 86400000)
      .toISOString().slice(0, 10);
    const tradingDaysSince = (latestDate) => (latestDate ? tradingDaysBetween(today, latestDate) : null);

    const [gainersAll, volumeAll, scopeAll, repairLogAll, screenerAll, visitDailyAll, visitCumulative] = await Promise.all([
      sbSelect(serviceKey, 'daily_gainers', 'select=trade_date,report_type,rise_reason,chart_analysis,updated_at&report_type=eq.daily&order=trade_date.desc&limit=200'),
      sbSelect(serviceKey, 'volume_stocks', 'select=trade_date,updated_at&order=trade_date.desc&limit=200'),
      sbSelect(serviceKey, 'market_scope_reports', 'select=report_date,items,updated_at&order=report_date.desc&limit=30'),
      // repair_issues.py(리서치자동화)가 남기는 자동 수리 기록 - 이 저장소는
      // 읽기만 한다(다른 표들과 동일한 원칙).
      sbSelect(serviceKey, 'repair_log', 'select=checked_at,pipeline,trade_date,issue,action,success&order=checked_at.desc&limit=20'),
      // 스크리너 Top10(개인 스터디용) - 별도 세션("종목추천-자동화" 프로젝트)에서
      // 매주 토요일 직접 upsert. GitHub Actions가 아니라 수신 여부만 확인 가능.
      sbSelect(serviceKey, 'screener_picks', 'select=run_date,rank,selection_reason,chart_analysis,updated_at&order=run_date.desc,rank.asc&limit=100'),
      // 방문자 현황(비로그인 포함, db/002_site_visits.sql) - 집계 함수가 직접 GROUP BY해서
      // 돌려주므로 1000행 제한 문제 없음.
      sbRpc(serviceKey, 'site_visit_daily_counts', { days_back: 29 }),
      sbRpc(serviceKey, 'site_visit_cumulative_total', {}),
    ]);

    // 장 마감(15:30 KST) 전에 저장된 행은 전날 시세를 당일로 잘못 적은 것일 수 있다
    // (2026-10-06 사건: 예약 실행이 자정을 넘겨 들어와 10/02 종가를 10/06으로 저장).
    const savedBeforeClose = (updatedAt, tradeDate) =>
      Boolean(updatedAt && tradeDate) && new Date(updatedAt) < new Date(tradeDate + 'T15:30:00+09:00');

    // ── 상승률 Top10 (daily_gainers, report_type=daily) ──
    const gainersLatestDate = gainersAll[0] ? gainersAll[0].trade_date : null;
    const gainersLatestRows = gainersAll.filter((r) => r.trade_date === gainersLatestDate);
    const gainersEmptyRise = gainersLatestRows.filter((r) => !r.rise_reason).length;
    const gainersEmptyChart = gainersLatestRows.filter((r) => !r.chart_analysis).length;
    const gainersDays = gainersLatestDate ? daysBetween(today, gainersLatestDate) : null;
    const gainersUpdatedAt = gainersLatestRows.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), gainersLatestRows[0]?.updated_at || null);
    const gainersEarly = savedBeforeClose(gainersUpdatedAt, gainersLatestDate);

    // ── 거래대금 Top10 (volume_stocks) ──
    const volumeLatestDate = volumeAll[0] ? volumeAll[0].trade_date : null;
    const volumeLatestRows = volumeAll.filter((r) => r.trade_date === volumeLatestDate);
    const volumeDays = volumeLatestDate ? daysBetween(today, volumeLatestDate) : null;
    const volumeUpdatedAt = volumeLatestRows.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), volumeLatestRows[0]?.updated_at || null);
    const volumeEarly = savedBeforeClose(volumeUpdatedAt, volumeLatestDate);

    // ── 마켓 스코프 (market_scope_reports) ──
    const scopeLatest = scopeAll[0] || null;
    const scopeItemCount = scopeLatest && Array.isArray(scopeLatest.items) ? scopeLatest.items.length : 0;
    const scopeDays = scopeLatest ? daysBetween(today, scopeLatest.report_date) : null;

    // ── 스크리너 Top10 (screener_picks, 매주 토요일 1회) ──
    const screenerLatestDate = screenerAll[0] ? screenerAll[0].run_date : null;
    const screenerLatestRows = screenerAll.filter((r) => r.run_date === screenerLatestDate);
    const screenerEmptyReason = screenerLatestRows.filter((r) => !r.selection_reason).length;
    const screenerEmptyChart = screenerLatestRows.filter((r) => !r.chart_analysis).length;
    const screenerDays = screenerLatestDate ? daysBetween(today, screenerLatestDate) : null;

    const pipelines = [
      {
        id: 'gainers',
        label: '당일 상승률 Top10',
        source: '네이버 증권 크롤링',
        script: '리서치자동화/scripts/collect_gainers.py',
        schedule: '매일 16:00 KST (개장일만, GitHub Actions)',
        table: 'daily_gainers (report_type=daily)',
        latestDate: gainersLatestDate,
        daysSinceLatest: gainersDays,
        rowCount: gainersLatestRows.length,
        expectedRowCount: 10,
        issues: [
          gainersLatestRows.length !== 10 && gainersLatestDate ? `종목 ${gainersLatestRows.length}/10건만 있음` : null,
          gainersEmptyRise > 0 ? `상승 이유 비어있는 종목 ${gainersEmptyRise}건` : null,
          gainersEmptyChart > 0 ? `차트 분석 비어있는 종목 ${gainersEmptyChart}건` : null,
          gainersEarly ? '장 마감(15:30) 전에 저장됨 - 전날 시세일 수 있어 확인 필요' : null,
        ].filter(Boolean),
        lastUpdatedAt: gainersUpdatedAt,
        status: freshnessStatus(tradingDaysSince(gainersLatestDate)),
      },
      {
        id: 'volume',
        label: '거래대금 Top10',
        source: '네이버 증권 크롤링',
        script: '리서치자동화/scripts/collect_gainers.py (같은 실행)',
        schedule: '매일 16:00 KST (개장일만, GitHub Actions)',
        table: 'volume_stocks',
        latestDate: volumeLatestDate,
        daysSinceLatest: volumeDays,
        rowCount: volumeLatestRows.length,
        expectedRowCount: 10,
        issues: [
          volumeLatestRows.length !== 10 && volumeLatestDate ? `종목 ${volumeLatestRows.length}/10건만 있음` : null,
          volumeEarly ? '장 마감(15:30) 전에 저장됨 - 전날 시세일 수 있어 확인 필요' : null,
        ].filter(Boolean),
        lastUpdatedAt: volumeUpdatedAt,
        status: freshnessStatus(tradingDaysSince(volumeLatestDate)),
      },
      {
        id: 'marketScope',
        label: '마켓 스코프',
        source: '텔레그램 공개 채널 13곳 + Gemini 이슈 탐지',
        script: '리서치자동화/scripts/collect_market_scope.py',
        schedule: '매일 (개장일, GitHub Actions)',
        table: 'market_scope_reports',
        latestDate: scopeLatest ? scopeLatest.report_date : null,
        daysSinceLatest: scopeDays,
        rowCount: scopeItemCount,
        expectedRowCount: 15,
        issues: [
          scopeLatest && scopeItemCount !== 15 ? `종목/이슈 ${scopeItemCount}/15건만 있음` : null,
        ].filter(Boolean),
        lastUpdatedAt: scopeLatest ? scopeLatest.updated_at : null,
        status: freshnessStatus(tradingDaysSince(scopeLatest ? scopeLatest.report_date : null)),
      },
      {
        id: 'screenerPicks',
        label: '이번 주 스크리닝 Top10',
        source: '별도 세션 직접 분석 (종목추천-자동화 프로젝트, GitHub Actions 아님)',
        script: '(자동화 스크립트 없음 — 개인 스터디용, 매주 토요일 수동/에이전트 실행)',
        schedule: '매주 토요일 1회',
        table: 'screener_picks',
        latestDate: screenerLatestDate,
        daysSinceLatest: screenerDays,
        rowCount: screenerLatestRows.length,
        expectedRowCount: 10,
        issues: [
          screenerLatestRows.length !== 10 && screenerLatestDate ? `종목 ${screenerLatestRows.length}/10건만 있음` : null,
          screenerEmptyReason > 0 ? `선정 이유 비어있는 종목 ${screenerEmptyReason}건` : null,
          screenerEmptyChart > 0 ? `차트 분석 비어있는 종목 ${screenerEmptyChart}건` : null,
        ].filter(Boolean),
        lastUpdatedAt: screenerLatestRows.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), screenerLatestRows[0]?.updated_at || null),
        status: freshnessStatusWeekly(screenerLatestDate ? tradingDaysBetween(today, screenerLatestDate) : null),
      },
      {
        id: 'news',
        label: '최신 경제 헤드라인',
        source: 'RSS 6개사(국내) + 네이버 뉴스 검색(해외)',
        script: 'api/news.js, api/naver-news.js',
        schedule: '방문자가 열 때마다 실시간 (저장 안 함)',
        table: '(없음 — 매번 실시간 호출)',
        latestDate: null,
        daysSinceLatest: null,
        rowCount: null,
        expectedRowCount: null,
        issues: [],
        lastUpdatedAt: null,
        status: 'na',
      },
    ];

    const recent7Days = {
      gainers: Array.from(new Set(gainersAll.map((r) => r.trade_date))).filter((d) => d >= sevenDaysAgo),
      volume: Array.from(new Set(volumeAll.map((r) => r.trade_date))).filter((d) => d >= sevenDaysAgo),
      marketScope: scopeAll.map((r) => r.report_date).filter((d) => d >= sevenDaysAgo),
      screenerPicks: Array.from(new Set(screenerAll.map((r) => r.run_date))).filter((d) => d >= sevenDaysAgo),
    };

    const repairLog = repairLogAll.map((r) => ({
      checkedAt: r.checked_at,
      pipeline: r.pipeline,
      tradeDate: r.trade_date,
      issue: r.issue,
      action: r.action,
      success: r.success,
    }));

    const visitToday = visitDailyAll.find((r) => r.visit_date === today) || {};
    const visitCum = (visitCumulative && visitCumulative[0]) || {};
    const visits = {
      today,
      todayMemberCount: Number(visitToday.member_count) || 0,
      todayGuestCount: Number(visitToday.guest_count) || 0,
      memberCumulativeTotal: Number(visitCum.member_cumulative) || 0,
      guestCumulativeTotal: Number(visitCum.guest_cumulative) || 0,
      daily: visitDailyAll.map((r) => ({
        date: r.visit_date,
        memberCount: Number(r.member_count),
        guestCount: Number(r.guest_count),
      })),
    };

    res.json({ checkedAt: new Date().toISOString(), today, pipelines, recent7Days, repairLog, visits });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
