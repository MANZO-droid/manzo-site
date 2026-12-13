-- 방문자(비로그인 포함) 추적용 표 + 집계 함수. 익명 visitor_id만 저장, 개인정보 없음.
-- 실행 방법: Supabase 대시보드 → SQL Editor → 이 파일 내용 붙여넣고 Run
-- (이 저장소 코드는 DDL을 자동 실행하지 않습니다 — 사람이 SQL Editor에서 직접 실행)
-- 2026-12-13: Supabase MCP 도구로 이미 적용 완료(nxvpipgvcrfkujbvjjak 프로젝트).
--             이 파일은 기록/재현용입니다.

create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  visit_date date not null,
  visitor_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists site_visits_visit_date_idx on public.site_visits (visit_date);
create index if not exists site_visits_visitor_id_idx on public.site_visits (visitor_id);

alter table public.site_visits enable row level security;
-- select 정책 없음 — 조회는 api/admin-status.js가 서비스 롤 키로 수행(RLS 우회).
-- insert는 브라우저가 anon key로 직접 한다(서버리스 함수 없이 기록하기 위함, Vercel 함수
-- 개수 제한 때문에 2026-12-13에 이렇게 바꿈 — 처음엔 api/track-visit.js를 만들었었다).
drop policy if exists "anon insert visits" on public.site_visits;
create policy "anon insert visits" on public.site_visits
  for insert
  to anon
  with check (true);

-- 최근 N일 일별 순방문자 수 (당일 중복 방문자 제외)
create or replace function public.site_visit_daily_counts(days_back int)
returns table(visit_date date, visitor_count bigint)
language sql
stable
as $$
  select visit_date, count(distinct visitor_id) as visitor_count
  from public.site_visits
  where visit_date >= (current_date - days_back)
  group by visit_date
  order by visit_date asc;
$$;

-- 개설 이후 누적 방문자 수 (일자별 순방문자 수의 합)
create or replace function public.site_visit_cumulative_total()
returns bigint
language sql
stable
as $$
  select count(*) from (
    select distinct visit_date, visitor_id from public.site_visits
  ) t;
$$;
