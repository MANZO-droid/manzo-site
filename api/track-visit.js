// 방문자 기록(비로그인 포함). POST /api/track-visit { visitorId }
// visitorId는 브라우저가 localStorage에 만들어 보내는 익명 UUID일 뿐, 개인정보 없음.
// 서비스 롤 키로 site_visits(db/002_site_visits.sql)에 1행 insert한다 — 인증 불필요(누구나 호출).

const SUPABASE_URL = 'https://nxvpipgvcrfkujbvjjak.supabase.co';

function todayKst() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST만 지원합니다' });
    return;
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY가 서버에 설정돼 있지 않습니다.' });
    return;
  }
  const visitorId = String((req.body || {}).visitorId || '').trim().slice(0, 64);
  if (!visitorId) {
    res.status(400).json({ error: 'visitorId가 필요합니다.' });
    return;
  }
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/site_visits`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ visit_date: todayKst(), visitor_id: visitorId }),
    });
    if (!r.ok) throw new Error(`insert 실패 ${r.status}: ${await r.text()}`);
    res.status(204).end();
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
