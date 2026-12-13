-- 방문 기록에 로그인 회원 여부를 구분해서 담을 수 있도록 user_id 추가.
-- 실행 방법: Supabase 대시보드 → SQL Editor → 이 파일 내용 붙여넣고 Run
-- (이 저장소 코드는 DDL을 자동 실행하지 않습니다 — 사람이 SQL Editor에서 직접 실행)
-- 2026-12-13: Supabase MCP 도구로 이미 적용 완료(nxvpipgvcrfkujbvjjak 프로젝트).
--             이 파일은 기록/재현용입니다.

alter table public.site_visits add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists site_visits_user_id_idx on public.site_visits (user_id);

-- 일별 집계: 가입자(= user_id 있는 행, user_id 기준 중복 제거) / 비가입자(= user_id 없는 행, visitor_id 기준 중복 제거)로 분리.
-- 반환 모양이 바뀌므로(기존: visitor_count 1열 → member_count/guest_count 2열) 기존 함수를 먼저 지운다.
drop function if exists public.site_visit_daily_counts(int);
drop function if exists public.site_visit_cumulative_total();

create or replace function public.site_visit_daily_counts(days_back int)
returns table(visit_date date, member_count bigint, guest_count bigint)
language sql
stable
as $$
  select
    visit_date,
    count(distinct user_id) filter (where user_id is not null) as member_count,
    count(distinct visitor_id) filter (where user_id is null) as guest_count
  from public.site_visits
  where visit_date >= (current_date - days_back)
  group by visit_date
  order by visit_date asc;
$$;

-- 누적: 개설 이후 일자별 가입자/비가입자 수의 합.
create or replace function public.site_visit_cumulative_total()
returns table(member_cumulative bigint, guest_cumulative bigint)
language sql
stable
as $$
  select
    (select count(*) from (select distinct visit_date, user_id from public.site_visits where user_id is not null) m) as member_cumulative,
    (select count(*) from (select distinct visit_date, visitor_id from public.site_visits where user_id is null) g) as guest_cumulative;
$$;
