alter table public.rec_invoice add column if not exists amount numeric;

create table public.rec_fund_flow (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, pay_date date, payer text, payee text, amount numeric, summary text, bill_no text);
create table public.rec_meal_fee (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, month date, income numeric, expense numeric, balance numeric, bill_no text);
create table public.rec_diners (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, dine_date date, meal text, persons numeric);
create table public.rec_swill (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, record_date date, weight_kg numeric, collector text);
create table public.rec_purchase_filing (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, arrive_date date, supplier text, category text, quantity text, filing_no text, batch_no text);
create table public.rec_cert_tag (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text, cert_no text, batch_no text, subject text, category text, issue_date date);
create table public.rec_znm_promise (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text, subject text, category text, valid_from date, valid_to date, batch_no text);
create table public.review_flags (license text not null, month date not null, reviewed boolean not null default true, note text, updated_at timestamptz not null default now(), primary key (license, month));

create index on public.rec_fund_flow (license, pay_date);
create index on public.rec_meal_fee (license, month);
create index on public.rec_diners (license, dine_date);
create index on public.rec_swill (license, record_date);
create index on public.rec_purchase_filing (license, arrive_date);
create index on public.rec_cert_tag (subject, category, issue_date);
create index on public.rec_cert_tag (batch_no);
create index on public.rec_znm_promise (subject, category);
create index on public.rec_znm_promise (batch_no);
create index on public.rec_fund_flow (dataset_id);
create index on public.rec_meal_fee (dataset_id);
create index on public.rec_diners (dataset_id);
create index on public.rec_swill (dataset_id);
create index on public.rec_purchase_filing (dataset_id);
create index on public.rec_cert_tag (dataset_id);
create index on public.rec_znm_promise (dataset_id);

alter table public.monthly_metrics
  add column invoice_amount numeric, add column paid_amount numeric, add column gap_amount numeric,
  add column invoice_no_pay int, add column pay_no_invoice int,
  add column meal_spend numeric, add column diners numeric, add column swill_kg numeric,
  add column filings int, add column filings_matched int, add column filings_dup int;

do $$ declare t text; begin
  foreach t in array array['rec_fund_flow','rec_meal_fee','rec_diners','rec_swill','rec_purchase_filing','rec_cert_tag','rec_znm_promise','review_flags'] loop
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

create or replace function public.recompute_reconcile() returns void language plpgsql security definer set search_path = public as $$
begin
  update monthly_metrics set invoice_amount = null, paid_amount = null, gap_amount = null, invoice_no_pay = null, pay_no_invoice = null,
    meal_spend = null, diners = null, swill_kg = null, filings = null, filings_matched = null, filings_dup = null where true;

  -- 规则一：钱菜一致（同食堂 + 同月 + 同供货主体）
  with inv as (
    select license, date_trunc('month', delivered_on)::date m, coalesce(supplier, '未填') s, sum(amount) a
    from rec_invoice where amount is not null and delivered_on is not null group by 1,2,3),
  pay as (
    select license, date_trunc('month', pay_date)::date m, coalesce(payee, '未填') s, sum(amount) a
    from rec_fund_flow where amount is not null and pay_date is not null group by 1,2,3),
  j as (
    select coalesce(i.license, p.license) license, coalesce(i.m, p.m) m, coalesce(i.a, 0) ia, coalesce(p.a, 0) pa
    from inv i full join pay p on i.license = p.license and i.m = p.m and i.s = p.s),
  agg as (
    select license, m, sum(ia) ia, sum(pa) pa, sum(abs(ia - pa)) gap,
      count(*) filter (where ia > 0 and pa = 0) inp, count(*) filter (where pa > 0 and ia = 0) pni
    from j group by 1,2)
  insert into monthly_metrics (license, month, invoice_amount, paid_amount, gap_amount, invoice_no_pay, pay_no_invoice)
  select license, m, ia, pa, gap, inp, pni from agg
  where exists (select 1 from rec_fund_flow f where f.license = agg.license)
  on conflict (license, month) do update set invoice_amount = excluded.invoice_amount, paid_amount = excluded.paid_amount,
    gap_amount = excluded.gap_amount, invoice_no_pay = excluded.invoice_no_pay, pay_no_invoice = excluded.pay_no_invoice;

  -- 规则二：支出与供餐一致
  insert into monthly_metrics (license, month, meal_spend)
  select license, date_trunc('month', month)::date, sum(expense) from rec_meal_fee where month is not null and expense is not null group by 1,2
  on conflict (license, month) do update set meal_spend = excluded.meal_spend;
  insert into monthly_metrics (license, month, diners)
  select license, date_trunc('month', dine_date)::date, sum(persons) from rec_diners where dine_date is not null and persons is not null group by 1,2
  on conflict (license, month) do update set diners = excluded.diners;
  insert into monthly_metrics (license, month, swill_kg)
  select license, date_trunc('month', record_date)::date, sum(weight_kg) from rec_swill where record_date is not null and weight_kg is not null group by 1,2
  on conflict (license, month) do update set swill_kg = excluded.swill_kg;

  -- 规则三：批次不断链
  with f as (
    select pf.license, date_trunc('month', pf.arrive_date)::date m,
      case
        when pf.batch_no is not null and (exists (select 1 from rec_cert_tag c where c.batch_no = pf.batch_no) or exists (select 1 from rec_znm_promise z where z.batch_no = pf.batch_no)) then 1
        else (select count(*) from rec_cert_tag c where c.subject = pf.supplier and c.category = pf.category and c.issue_date = pf.arrive_date and (c.license is null or c.license = pf.license))
           + (select count(*) from rec_znm_promise z where z.subject = pf.supplier and z.category = pf.category and pf.arrive_date between coalesce(z.valid_from, pf.arrive_date) and coalesce(z.valid_to, pf.arrive_date) and (z.license is null or z.license = pf.license))
      end hits
    from rec_purchase_filing pf where pf.arrive_date is not null)
  insert into monthly_metrics (license, month, filings, filings_matched, filings_dup)
  select license, m, count(*), count(*) filter (where hits = 1), count(*) filter (where hits > 1) from f group by 1,2
  on conflict (license, month) do update set filings = excluded.filings, filings_matched = excluded.filings_matched, filings_dup = excluded.filings_dup;
end $$;
revoke all on function public.recompute_reconcile() from public, anon, authenticated;
grant execute on function public.recompute_reconcile() to service_role;

create or replace function public.recompute_metrics_hours(p_hours numeric default 48) returns void language plpgsql security definer set search_path = public as $$
begin
  perform recompute_metrics();
  update monthly_metrics mm set retention_ok = coalesce(x.ok, 0)
  from (select license, date_trunc('month', sample_at)::date m,
          count(*) filter (where destroy_at - sample_at >= make_interval(secs => p_hours * 3600)) ok
        from rec_retention where sample_at is not null group by 1, 2) x
  where mm.license = x.license and mm.month = x.m;
  perform recompute_reconcile();
end $$;
revoke all on function public.recompute_metrics_hours(numeric) from public, anon, authenticated;
grant execute on function public.recompute_metrics_hours(numeric) to service_role;

-- 示例对账数据（只给示例食堂）
do $$
declare ds_f uuid; ds_m uuid; ds_d uuid; ds_s uuid; ds_p uuid; ds_c uuid; ds_z uuid; ds_i uuid;
begin
  perform setseed(0.7);
  select id into ds_i from datasets where is_sample and table_type = 'invoice' limit 1;
  if ds_i is null then return; end if;
  insert into datasets(table_type,file_name,is_sample,status) values ('fund_flow','示例数据',true,'done') returning id into ds_f;
  insert into datasets(table_type,file_name,is_sample,status) values ('meal_fee','示例数据',true,'done') returning id into ds_m;
  insert into datasets(table_type,file_name,is_sample,status) values ('diners','示例数据',true,'done') returning id into ds_d;
  insert into datasets(table_type,file_name,is_sample,status) values ('swill','示例数据',true,'done') returning id into ds_s;
  insert into datasets(table_type,file_name,is_sample,status) values ('purchase_filing','示例数据',true,'done') returning id into ds_p;
  insert into datasets(table_type,file_name,is_sample,status) values ('cert_tag','示例数据',true,'done') returning id into ds_c;
  insert into datasets(table_type,file_name,is_sample,status) values ('znm_promise','示例数据',true,'done') returning id into ds_z;

  update rec_invoice set amount = round((200 + random() * 1800)::numeric, 2) where dataset_id = ds_i;

  insert into rec_fund_flow(dataset_id, license, pay_date, payer, payee, amount, summary, bill_no)
  select ds_f, x.license, (x.m + interval '27 days')::date, c.name, x.s,
    round(x.a * case when abs(hashtext(x.license)) % 5 = 0 then 0.9 when abs(hashtext(x.license)) % 7 = 0 then 1.06 else 1 end, 2),
    '食材货款', null
  from (select license, date_trunc('month', delivered_on)::date m, supplier s, sum(amount) a from rec_invoice where dataset_id = ds_i group by 1,2,3) x
  join canteens c on c.license = x.license
  where not (abs(hashtext(x.license || x.s)) % 11 = 0);

  insert into rec_diners(dataset_id, license, dine_date, meal, persons)
  select ds_d, license, menu_date, meal, 300 + abs(hashtext(license)) % 900 + floor(random() * 40)::int from rec_menu r
  where exists (select 1 from canteens c where c.license = r.license and c.is_sample) and meal = '午餐';

  insert into rec_meal_fee(dataset_id, license, month, income, expense, balance)
  select ds_m, license, m, round(e * 1.03, 2), e, round(e * 0.03, 2) from (
    select license, date_trunc('month', dine_date)::date m,
      round((sum(persons) * (9 + (abs(hashtext(license)) % 6)) * case when abs(hashtext(license)) % 9 = 0 and max(dine_date) >= '2026-11-01' then 1.4 else 1 end * (0.97 + random() * 0.06))::numeric, 2) e
    from rec_diners where dataset_id = ds_d group by 1,2) y;

  insert into rec_swill(dataset_id, license, record_date, weight_kg, collector)
  select ds_s, license, dine_date, round((persons * (0.05 + random() * 0.03))::numeric, 1), '城区餐厨垃圾收运公司' from rec_diners where dataset_id = ds_d;

  insert into rec_purchase_filing(dataset_id, license, arrive_date, supplier, category, quantity, filing_no, batch_no)
  select ds_p, license, delivered_on, supplier, product, null, 'BB' || id, null from rec_invoice where dataset_id = ds_i;

  insert into rec_cert_tag(dataset_id, license, cert_no, batch_no, subject, category, issue_date)
  select ds_c, null, 'HGZ' || id, 'PC' || id, supplier, category, arrive_date from rec_purchase_filing
  where dataset_id = ds_p and random() < 0.82;
  insert into rec_cert_tag(dataset_id, license, cert_no, batch_no, subject, category, issue_date)
  select ds_c, null, 'HGZ' || id || 'B', 'PC' || id || 'B', supplier, category, arrive_date from rec_purchase_filing
  where dataset_id = ds_p and random() < 0.04;

  update datasets d set row_count = case d.table_type
    when 'fund_flow' then (select count(*) from rec_fund_flow) when 'meal_fee' then (select count(*) from rec_meal_fee)
    when 'diners' then (select count(*) from rec_diners) when 'swill' then (select count(*) from rec_swill)
    when 'purchase_filing' then (select count(*) from rec_purchase_filing) when 'cert_tag' then (select count(*) from rec_cert_tag)
    else 0 end
  where d.id in (ds_f, ds_m, ds_d, ds_s, ds_p, ds_c, ds_z);
  perform recompute_reconcile();
end $$;