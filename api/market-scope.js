// [읽기 전용] Supabase market_scope_reports → 프론트가 쓰기 좋은 형태로 반환
// GET /api/market-scope                →  { current: {...오늘 리포트 전체...},
//                                           history: [{ report_date, range_label, message_count,
//                                                       channel_count, updated_at }, ...] }
// GET /api/market-scope?date=YYYY-MM-DD →  { report: {...그 날 하루 리포트 전체...} }
// 공개(anon) key만 사용 (읽기 전용, RLS로 보호). 별도 환경변수 설정 불필요.
//
// 2026-08-01: market-scope-data.json 하드코딩을 대체 — 날짜별로 한 행씩
// upsert되는 market_scope_reports 테이블에서 최신 날짜를 current로,
// 나머지를 history로 구성해 기존 프론트 코드가 기대하던 모양 그대로 응답한다.
//
// 2026-11-17: 응답 크기 축소 — 기사 원문(full_text)을 응답에서 뺀다.
// full_text는 기사 모달(index.html openArticleModal)이 쓰지 않는 필드인데
// 응답 전체의 약 76%(8.3MB/11MB)를 차지해 Vercel CDN 캐시 한도(10MB)를 넘기고
// 있었다. DB(market_scope_reports)에는 그대로 남아 있으므로 다시 필요해지면
// 여기서 필드를 추가하면 된다. 프론트가 실제로 쓰는 url/title/summary만 남긴다.
//
// 2026-12-01: 과거 리포트 본문 지연 조회 — 기본 응답에서 history의 items/articles
// (과거 29일치 본문)를 뺀다. 화면의 과거 리포트 목록은 날짜·수집범위만 쓰고,
// 본문은 사용자가 그 날짜를 눌렀을 때 ?date=로 한 날치만 받아간다.
// 30일치 응답이 약 2.79MB → 0.15MB 수준으로 줄어 Fast Origin Transfer가 크게 준다.

const SUPABASE_URL = 'https://nxvpipgvcrfkujbvjjak.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im54dnBpcGd2Y3Jma3VqYnZqamFrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1MTA5NTAsImV4cCI6MjA5ODA4Njk1MH0.QXJs2t980WJ_tiXFsFFUWubftHb30r5IpoA1-09qBPk';

// CDN 3시간 / 브라우저 5분. 같은 날 upsert된 리포트가 최대 3시간 늦게 보일 수 있어
// (그 사이 첫 요청이 백그라운드 재검증을 걸면 다음 요청부터 최신), 30분이던
// 2026-11-17 정책보다 원본(Supabase) 전송량을 크게 줄인다.
const CACHE_CONTROL = 'public, max-age=300, s-maxage=10800, stale-while-revalidate=86400';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// 기사 1건 → 프론트(기사 모달: 제목·요약·원문 링크)가 쓰는 필드만.
function toArticle(a) {
  return {
    url: a.url,
    title: a.title,
    summary: a.summary,
  };
}

// 종목/이슈 1건 → 기존 필드는 그대로 두고(프론트 표가 쓰는 값들),
// 기사 배열만 가볍게 만든다.
function toItem(it) {
  return Object.assign({}, it, {
    articles: (it.articles || []).map(toArticle),
  });
}

function toReport(r) {
  return {
    report_date: r.report_date,
    range_label: r.range_label,
    message_count: r.message_count,
    channel_count: r.channel_count,
    items: (r.items || []).map(toItem),
    // 2026-11-17: 같은 날짜에 리포트가 다시 만들어지는(upsert) 경우를 프론트가
    // 알아챌 수 있도록 표의 갱신시각을 함께 보낸다. index.html의 poll()이
    // 기준일 + 이 값으로 버전을 비교한다. 값이 없으면 프론트는 응답 내용으로 대신한다.
    updated_at: r.updated_at || null,
  };
}

// history 목록 버튼·모달 머리말에 쓰는 메타데이터만. items/articles는 넣지 않는다.
function toHistoryEntry(r) {
  return {
    report_date: r.report_date,
    range_label: r.range_label || '',
    message_count: r.message_count || 0,
    channel_count: r.channel_count || 0,
    updated_at: r.updated_at || null,
  };
}

async function supabaseReportQuery(query) {
  const url = `${SUPABASE_URL}/rest/v1/market_scope_reports?${query}`;
  const r = await fetch(url, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY },
  });
  if (!r.ok) throw new Error('Supabase 조회 실패 ' + r.status + ': ' + (await r.text()));
  return r.json();
}

// history 목록용 질문 — items(jsonb, 과거 본문 포함)를 아예 읽지 않는다.
// 30행을 통째로("select=*") 읽으면 무거워서 Supabase statement timeout(57014)이
// 날 수 있어, 무거운 본문은 최신 1행만 읽는다.
const HISTORY_COLUMNS = 'report_date,range_label,message_count,channel_count,updated_at';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', CACHE_CONTROL);
  try {
    const { date } = req.query || {};

    // ── 날짜 1일치 본문 조회 (과거 리포트 모달에서 지연 요청) ──
    if (date) {
      if (!DATE_RE.test(date)) {
        // 잘못된 요청은 캐시하지 않는다.
        res.setHeader('Cache-Control', 'no-store');
        res.status(400).json({ error: 'date 형식이 올바르지 않습니다 (YYYY-MM-DD)' });
        return;
      }
      const rows = await supabaseReportQuery(
        `select=*&report_date=eq.${date}&order=report_date.desc&limit=1`
      );
      if (!rows.length) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).json({ error: '해당 날짜의 리포트가 없습니다: ' + date });
        return;
      }
      res.json({ report: toReport(rows[0]) });
      return;
    }

    // ── 기본: 최신 1일치 본문(current) + 나머지 날짜의 메타만(history) ──
    const latestRows = await supabaseReportQuery('select=*&order=report_date.desc&limit=1');
    if (!latestRows.length) {
      return res.json({ current: {}, history: [] });
    }
    const latest = latestRows[0];
    const historyRows = await supabaseReportQuery(
      `select=${HISTORY_COLUMNS}&report_date=lt.${latest.report_date}` +
        '&order=report_date.desc&limit=29'
    );
    res.json({ current: toReport(latest), history: historyRows.map(toHistoryEntry) });
  } catch (e) {
    // 실패 응답이 CDN에 3시간 동안 박히지 않게 한다.
    res.setHeader('Cache-Control', 'no-store');
    res.status(500).json({ error: e.message });
  }
};
