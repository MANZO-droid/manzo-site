-- 발행어음 금리표 (설계: docs/superpowers/specs/2026-12-13-deposit-rates-design.md)
-- 증권사 공식 페이지에서 사람이 확인한 값만 담는다. 개인·원화·일반형 기준, 세전 연 수익률(%).
-- rate 가 null 이면 "미확인". 누구나 읽을 수 있고, 쓰기는 service role 만 가능하다.
-- 이 파일은 "추가만" 한다(기존 표·정책 변경 없음).

create table if not exists public.issued_note_rates (
  company text not null check (char_length(company) between 1 and 40),
  product_type text not null check (product_type in ('수시형', '약정형', '적립형')),
  term_label text not null check (char_length(term_label) between 1 and 30),   -- 증권사가 표시한 기간
  compare_months int check (compare_months in (1, 3, 6, 9, 12)),               -- 예금과 비교할 기간, 없으면 null
  rate numeric(5, 2) check (rate >= 0 and rate < 20),
  base_date date,                                                             -- 증권사 표시 기준일
  source_url text not null check (source_url ~ '^https://'),
  checked_at date not null,                                                   -- 공식 페이지 확인일
  note text check (char_length(note) <= 200),
  primary key (company, product_type, term_label),
  check (rate is null or base_date is not null)
);
alter table public.issued_note_rates enable row level security;
revoke all on public.issued_note_rates from anon, authenticated;
grant select on public.issued_note_rates to anon, authenticated;
grant all on public.issued_note_rates to service_role;
drop policy if exists issued_note_rates_read on public.issued_note_rates;
create policy issued_note_rates_read on public.issued_note_rates for select to anon, authenticated using (true);

insert into public.issued_note_rates
  (company, product_type, term_label, compare_months, rate, base_date, source_url, checked_at, note)
select v.company, v.product_type, v.term_label, v.compare_months, v.rate, s.base_date, s.source_url, date '2026-12-13', s.note
from (values
  ('한국투자증권', date '2026-12-02', 'https://securities.koreainvestment.com/main/mall/openptrade/_static/TF02mg000001.jsp?tab=2', null),
  ('키움증권',     date '2026-12-08', 'https://www.kiwoom.com/wm/bil/bd000/bilBdInfoView', null),
  ('KB증권',       date '2026-11-30', 'https://www.kbsec.com/go.able?linkcd=m01090010', null),
  ('하나증권',     date '2026-11-27', 'https://www.hanaw.com/main/finance/drownBill/NS_010100_P1.cmd', null),
  ('미래에셋증권', date '2026-12-07', 'https://securities.miraeasset.com/', null),
  ('메리츠증권',   date '2026-12-11', 'https://home.imeritz.com/cust/ntcevnt/NtcMatr.do?UseParam=bbsGrpId:bascGrp!bbsId:help13!bbsCnttTurnNo:3966', null),
  ('신한투자증권', date '2026-11-30', 'https://www.shinhansec.com/siw/wealth-management/bond-rp/580304/view.do', null),
  ('NH투자증권',   null::date,        'https://www.nhsec.com/', '공식 페이지에서 금리를 확인하지 못함'),
  ('삼성증권',     null::date,        'https://www.samsungpop.com/', '휴일 홈페이지 운영 중단으로 확인하지 못함')
) as s(company, base_date, source_url, note)
join (values
  ('한국투자증권', '수시형', '수시', null::int, 3.10::numeric),
  ('한국투자증권', '약정형', '7~30일', 1, 3.10),
  ('한국투자증권', '약정형', '31~60일', null, 3.10),
  ('한국투자증권', '약정형', '61~90일', 3, 3.10),
  ('한국투자증권', '약정형', '91~180일', 6, 3.60),
  ('한국투자증권', '약정형', '181~270일', 9, 3.95),
  ('한국투자증권', '약정형', '271~364일', null, 4.15),
  ('한국투자증권', '약정형', '365일', 12, 4.15),
  ('한국투자증권', '적립형', '365일', 12, 4.65),
  ('키움증권', '수시형', '수시', null, 3.15),
  ('키움증권', '약정형', '7~30일', 1, 3.15),
  ('키움증권', '약정형', '31~90일', 3, 3.20),
  ('키움증권', '약정형', '91~180일', 6, 3.60),
  ('키움증권', '약정형', '181~270일', 9, 4.05),
  ('키움증권', '약정형', '271~364일', null, 4.10),
  ('키움증권', '약정형', '365일', 12, 4.20),
  ('KB증권', '수시형', '수시', null, 2.85),
  ('KB증권', '약정형', '30일', 1, 2.85),
  ('KB증권', '약정형', '90일', 3, 3.15),
  ('KB증권', '약정형', '180일', 6, 3.80),
  ('KB증권', '약정형', '270일', 9, 4.00),
  ('KB증권', '약정형', '360일', 12, 4.00),
  ('KB증권', '적립형', '12개월', 12, 4.35),
  ('하나증권', '수시형', '1~365일', null, 3.10),
  ('하나증권', '약정형', '61~90일', 3, 3.10),
  ('하나증권', '약정형', '91~180일', 6, 3.45),
  ('하나증권', '약정형', '181~270일', 9, 3.85),
  ('하나증권', '약정형', '271~364일', null, 4.15),
  ('하나증권', '약정형', '365일', 12, 4.20),
  ('하나증권', '적립형', '365일', 12, 4.65),
  ('미래에셋증권', '수시형', '1~365일', null, 2.95),
  ('미래에셋증권', '약정형', '31~60일', 1, 2.95),
  ('미래에셋증권', '약정형', '61~90일', 3, 2.95),
  ('미래에셋증권', '약정형', '91~180일', 6, 3.40),
  ('미래에셋증권', '약정형', '181~270일', 9, 3.90),
  ('미래에셋증권', '약정형', '271~364일', null, 4.10),
  ('미래에셋증권', '약정형', '365일', 12, 4.10),
  ('메리츠증권', '수시형', '365일', null, 2.75),
  ('메리츠증권', '약정형', '31~60일', 1, 2.95),
  ('메리츠증권', '약정형', '61~90일', 3, 2.95),
  ('메리츠증권', '약정형', '91~180일', 6, 3.55),
  ('메리츠증권', '약정형', '181~270일', 9, 4.05),
  ('메리츠증권', '약정형', '271~364일', null, 4.20),
  ('메리츠증권', '약정형', '365일', 12, 4.20),
  ('신한투자증권', '수시형', '수시', null, 3.15),
  ('신한투자증권', '약정형', '90일', 3, 3.15),
  ('신한투자증권', '약정형', '180일', 6, 3.50),
  ('신한투자증권', '약정형', '270일', 9, 3.70),
  ('신한투자증권', '약정형', '365일', 12, 4.15),
  ('NH투자증권', '약정형', '365일', 12, null),
  ('삼성증권', '약정형', '365일', 12, null)
) as v(company, product_type, term_label, compare_months, rate) using (company)
on conflict (company, product_type, term_label) do update set
  compare_months = excluded.compare_months, rate = excluded.rate, base_date = excluded.base_date,
  source_url = excluded.source_url, checked_at = excluded.checked_at, note = excluded.note
where public.issued_note_rates.checked_at <= excluded.checked_at;
