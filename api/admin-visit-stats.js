// [관리자 전용] 방문자 현황. admin-status.js와 동일한 패턴으로 로그인 토큰을 ADMIN_EMAIL과
// 대조해 검증한 뒤, site_visits 집계 함수(db/002_site_visits.sql)를 서비스 롤 키로 호출한다.
// GET /api/admin-visit-stats → { today, todayCount, cumulativeTotal, daily: [{date, count}, ...] }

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

function todayKst() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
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
  const H = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const call = (name, body) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: H, body: JSON.stringify(body) });

  try {
    const [dailyRes, totalRes] = await Promise.all([
      call('site_visit_daily_counts', { days_back: 29 }),
      call('site_visit_cumulative_total', {}),
    ]);
    if (!dailyRes.ok) throw new Error(`일별 방문자 조회 실패 ${dailyRes.status}: ${await dailyRes.text()}`);
    if (!totalRes.ok) throw new Error(`누적 방문자 조회 실패 ${totalRes.status}: ${await totalRes.text()}`);

    const dailyRows = await dailyRes.json();
    const cumulativeTotal = await totalRes.json();
    const today = todayKst();
    const daily = dailyRows.map((r) => ({ date: r.visit_date, count: Number(r.visitor_count) }));
    const todayRow = daily.find((d) => d.date === today);

    res.json({
      today,
      todayCount: todayRow ? todayRow.count : 0,
      cumulativeTotal: Number(cumulativeTotal) || 0,
      daily,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
