-- 발행어음 특판 + 매일 갱신용 안전장치 (설계: docs/superpowers/specs/2026-12-13-deposit-rates-design.md)
-- 특판은 product_type = '특판'. 조건 없이 받는 금리가 아니므로 화면에서 최고금리로만 보여준다.

alter table public.issued_note_rates drop constraint if exists issued_note_rates_product_type_check;
alter table public.issued_note_rates add constraint issued_note_rates_product_type_check
  check (product_type in ('수시형', '약정형', '적립형', '특판'));
alter table public.issued_note_rates
  add column if not exists target text check (char_length(target) <= 200),            -- 가입 대상
  add column if not exists limit_text text check (char_length(limit_text) <= 120),    -- 1인·총 한도
  add column if not exists period_text text check (char_length(period_text) <= 120),  -- 판매 기간
  add column if not exists sale_status text check (sale_status in ('판매중', '확인필요', '종료'));
alter table public.issued_note_rates drop constraint if exists issued_note_rates_special_check;
alter table public.issued_note_rates add constraint issued_note_rates_special_check
  check ((product_type = '특판') = (sale_status is not null));

-- 바뀐 값의 기록(잘못 바뀌었을 때 되돌리는 근거). 외부에는 공개하지 않는다.
create table if not exists public.issued_note_rate_changes (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  before_row jsonb,
  after_row jsonb not null
);
alter table public.issued_note_rate_changes enable row level security;
revoke all on public.issued_note_rate_changes from anon, authenticated;
grant all on public.issued_note_rate_changes to service_role;

-- 매일 갱신은 반드시 이 함수로 한다. 의심스러운 값은 저장하지 않고 이유와 함께 돌려준다.
-- 입력: [{company, product_type, term_label, compare_months, rate, base_date, source_url, target, limit_text, period_text, sale_status}]
create or replace function public.apply_issued_note_rates(p_items jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  i jsonb;
  old_row public.issued_note_rates;
  new_row public.issued_note_rates;
  today date := (now() at time zone 'Asia/Seoul')::date;
  reason text;
  result jsonb := '[]'::jsonb;
begin
  for i in select * from jsonb_array_elements(p_items) loop
    reason := null;
    old_row := null;
    begin
      select * into old_row from public.issued_note_rates r
        where r.company = i->>'company' and r.product_type = i->>'product_type' and r.term_label = i->>'term_label';
      new_row := jsonb_populate_record(old_row, i);
      new_row.checked_at := today;
      if new_row.rate is not null then new_row.note := i->>'note'; end if;

      if not exists (select 1 from public.issued_note_rates r where r.company = new_row.company) then
        reason := '등록되지 않은 증권사';
      elsif new_row.rate is null or new_row.rate < 0.5 or new_row.rate > 10 then
        reason := '금리가 비었거나 0.5~10% 범위를 벗어남';
      elsif new_row.base_date is null or new_row.base_date > today + 7 then
        reason := '기준일이 없거나 너무 먼 미래';
      elsif old_row.base_date is not null and new_row.base_date < old_row.base_date then
        reason := '저장된 값보다 오래된 기준일(옛 화면일 수 있음)';
      elsif new_row.product_type <> '특판' and old_row.rate is not null and abs(new_row.rate - old_row.rate) > 0.5 then
        reason := '한 번에 0.5%p 넘게 바뀜(사람 확인 필요)';
      end if;

      if reason is null then
        insert into public.issued_note_rates select new_row.*
        on conflict (company, product_type, term_label) do update set
          compare_months = excluded.compare_months, rate = excluded.rate, base_date = excluded.base_date,
          source_url = excluded.source_url, checked_at = excluded.checked_at, note = excluded.note,
          target = excluded.target, limit_text = excluded.limit_text, period_text = excluded.period_text,
          sale_status = excluded.sale_status;
        if (to_jsonb(old_row) - 'checked_at') is distinct from (to_jsonb(new_row) - 'checked_at') then
          insert into public.issued_note_rate_changes (before_row, after_row)
            values (case when old_row.company is null then null else to_jsonb(old_row) end, to_jsonb(new_row));
        end if;
      end if;
    exception when others then
      reason := sqlerrm;
    end;
    result := result || jsonb_build_object(
      'item', concat_ws(' ', i->>'company', i->>'product_type', i->>'term_label'),
      'before', old_row.rate, 'after', i->'rate',
      'status', case when reason is null then '저장' else '거부' end, 'reason', reason);
  end loop;
  return result;
end $$;
revoke all on function public.apply_issued_note_rates(jsonb) from public, anon, authenticated;
grant execute on function public.apply_issued_note_rates(jsonb) to service_role;
