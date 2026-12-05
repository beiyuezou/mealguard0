
create table public.datasets (
  id uuid primary key default gen_random_uuid(),
  table_type text not null,
  file_name text not null,
  is_sample boolean not null default false,
  mapping jsonb not null default '{}'::jsonb,
  report jsonb not null default '{}'::jsonb,
  status text not null default 'importing',
  row_count integer not null default 0,
  created_at timestamptz not null default now()
);
create table public.canteens (
  license text primary key,
  name text not null,
  region text not null default '未知地区',
  is_sample boolean not null default false
);
create table public.rec_retention (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, sample_at timestamptz, destroy_at timestamptz, meal text, dish text);
create table public.rec_invoice (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, delivered_on date, order_no text, supplier text, product text);
create table public.rec_temp_alert (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, alert_at timestamptz, reading text, handling text, handled boolean, duration_min numeric);
create table public.rec_disinfection (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, start_at timestamptz, duration_min numeric);
create table public.rec_trace (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, record_date date, food_name text, quantity text);
create table public.rec_menu (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, menu_date date, meal text, dish text);
create table public.rec_check (id bigserial primary key, dataset_id uuid not null references public.datasets(id) on delete cascade, license text not null, check_date date, source text, result text, passed boolean);

create index on public.rec_retention (license, sample_at);
create index on public.rec_invoice (license, delivered_on);
create index on public.rec_temp_alert (license, alert_at);
create index on public.rec_disinfection (license, start_at);
create index on public.rec_trace (license, record_date);
create index on public.rec_menu (license, menu_date);
create index on public.rec_check (license, check_date);
create index on public.rec_retention (dataset_id);
create index on public.rec_invoice (dataset_id);
create index on public.rec_temp_alert (dataset_id);
create index on public.rec_disinfection (dataset_id);
create index on public.rec_trace (dataset_id);
create index on public.rec_menu (dataset_id);
create index on public.rec_check (dataset_id);

create table public.monthly_metrics (
  license text not null,
  month date not null,
  open_days int not null default 0,
  retention_records int not null default 0,
  retention_days int not null default 0,
  retention_ok int not null default 0,
  retention_timed int not null default 0,
  disinfection_days int not null default 0,
  disinfection_records int not null default 0,
  alert_count int not null default 0,
  alert_avg_min numeric,
  alert_unhandled int not null default 0,
  invoice_records int not null default 0,
  invoice_days int not null default 0,
  invoice_products int not null default 0,
  traced_products int not null default 0,
  trace_records int not null default 0,
  top_supplier text,
  top_supplier_share numeric,
  menu_records int not null default 0,
  check_count int not null default 0,
  check_failed int not null default 0,
  primary key (license, month)
);
create index on public.monthly_metrics (month);

create table public.app_settings (id int primary key default 1, thresholds jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
insert into public.app_settings (id) values (1);

create table public.chat_threads (id uuid primary key default gen_random_uuid(), title text not null default '新对话', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.chat_messages (id uuid primary key default gen_random_uuid(), thread_id uuid not null references public.chat_threads(id) on delete cascade, role text not null, content text not null default '', tools jsonb not null default '[]'::jsonb, created_at timestamptz not null default now());
create index on public.chat_messages (thread_id, created_at);

do $$ declare t text; begin
  foreach t in array array['datasets','canteens','rec_retention','rec_invoice','rec_temp_alert','rec_disinfection','rec_trace','rec_menu','rec_check','monthly_metrics','app_settings','chat_threads','chat_messages'] loop
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to service_role;

create or replace function public.recompute_metrics() returns void language plpgsql security definer set search_path = public as $$
begin
  delete from monthly_metrics;
  with
  keys as (
    select license, date_trunc('month', sample_at)::date m from rec_retention where sample_at is not null
    union select license, date_trunc('month', delivered_on)::date from rec_invoice where delivered_on is not null
    union select license, date_trunc('month', start_at)::date from rec_disinfection where start_at is not null
    union select license, date_trunc('month', menu_date)::date from rec_menu where menu_date is not null
    union select license, date_trunc('month', alert_at)::date from rec_temp_alert where alert_at is not null
    union select license, date_trunc('month', record_date)::date from rec_trace where record_date is not null
  ),
  menu as (select license, date_trunc('month', menu_date)::date m, count(*) n, count(distinct menu_date) d from rec_menu group by 1,2),
  ret as (select license, date_trunc('month', sample_at)::date m, count(*) n, count(distinct sample_at::date) d,
    count(*) filter (where destroy_at is not null and destroy_at - sample_at >= interval '48 hours') ok,
    count(*) filter (where destroy_at is not null) timed from rec_retention where sample_at is not null group by 1,2),
  dis as (select license, date_trunc('month', start_at)::date m, count(*) n, count(distinct start_at::date) d from rec_disinfection where start_at is not null group by 1,2),
  alr as (select license, date_trunc('month', alert_at)::date m, count(*) n, avg(duration_min) a, count(*) filter (where handled is not true) u from rec_temp_alert where alert_at is not null group by 1,2),
  inv as (select license, date_trunc('month', delivered_on)::date m, count(*) n, count(distinct delivered_on) d, count(distinct product) p from rec_invoice where delivered_on is not null group by 1,2),
  sup as (select distinct on (license, m) license, m, supplier, cnt::numeric / sum(cnt) over (partition by license, m) share from (
    select license, date_trunc('month', delivered_on)::date m, supplier, count(*) cnt from rec_invoice where delivered_on is not null and supplier is not null group by 1,2,3) s
    order by license, m, cnt desc),
  trc as (select license, date_trunc('month', record_date)::date m, count(*) n from rec_trace where record_date is not null group by 1,2),
  traced as (select i.license, date_trunc('month', i.delivered_on)::date m, count(distinct i.product) p from rec_invoice i
    where exists (select 1 from rec_trace t where t.license = i.license and t.food_name = i.product and date_trunc('month', t.record_date) = date_trunc('month', i.delivered_on)) group by 1,2),
  chk as (select license, date_trunc('month', check_date)::date m, count(*) n, count(*) filter (where passed is false) f from rec_check where check_date is not null group by 1,2)
  insert into monthly_metrics
  select k.license, k.m,
    coalesce(nullif(menu.d,0), (select count(*) from generate_series(k.m, (k.m + interval '1 month' - interval '1 day')::date, interval '1 day') g where extract(isodow from g) < 6))::int,
    coalesce(ret.n,0), coalesce(ret.d,0), coalesce(ret.ok,0), coalesce(ret.timed,0),
    coalesce(dis.d,0), coalesce(dis.n,0),
    coalesce(alr.n,0), alr.a, coalesce(alr.u,0),
    coalesce(inv.n,0), coalesce(inv.d,0), coalesce(inv.p,0), coalesce(traced.p,0), coalesce(trc.n,0),
    sup.supplier, sup.share, coalesce(menu.n,0), coalesce(chk.n,0), coalesce(chk.f,0)
  from keys k
  join canteens c on c.license = k.license
  left join menu on menu.license=k.license and menu.m=k.m
  left join ret on ret.license=k.license and ret.m=k.m
  left join dis on dis.license=k.license and dis.m=k.m
  left join alr on alr.license=k.license and alr.m=k.m
  left join inv on inv.license=k.license and inv.m=k.m
  left join sup on sup.license=k.license and sup.m=k.m
  left join trc on trc.license=k.license and trc.m=k.m
  left join traced on traced.license=k.license and traced.m=k.m
  left join chk on chk.license=k.license and chk.m=k.m;
end $$;
revoke all on function public.recompute_metrics() from public, anon, authenticated;
grant execute on function public.recompute_metrics() to service_role;

-- 示例数据
do $$
declare
  ds_r uuid; ds_i uuid; ds_a uuid; ds_d uuid; ds_t uuid; ds_m uuid; ds_c uuid;
  regions text[] := array['杭州市','宁波市','温州市','金华市','绍兴市','台州市'];
  towns text[] := array['西湖','鄞州','鹿城','婺城','越城','椒江','余杭','海曙','瓯海','义乌','柯桥','黄岩','滨江','北仑','乐清'];
  kinds text[] := array['实验小学','第一中学','第二小学','外国语学校','中学','育才小学'];
  products text[] := array['大米','猪肉','鸡蛋','青菜','土豆','豆腐','鸡腿','牛奶','胡萝卜','西红柿','食用油','带鱼'];
  dishes text[] := array['红烧肉','番茄炒蛋','清炒青菜','土豆丝','麻婆豆腐','鸡腿饭','红烧带鱼','胡萝卜炒肉'];
  i int; q numeric; lic text; reg text; d date; mi int; meal text; prod text; sup text;
begin
  perform setseed(0.42);
  insert into datasets(table_type,file_name,is_sample,status) values ('retention','示例数据',true,'done') returning id into ds_r;
  insert into datasets(table_type,file_name,is_sample,status) values ('invoice','示例数据',true,'done') returning id into ds_i;
  insert into datasets(table_type,file_name,is_sample,status) values ('temp_alert','示例数据',true,'done') returning id into ds_a;
  insert into datasets(table_type,file_name,is_sample,status) values ('disinfection','示例数据',true,'done') returning id into ds_d;
  insert into datasets(table_type,file_name,is_sample,status) values ('trace','示例数据',true,'done') returning id into ds_t;
  insert into datasets(table_type,file_name,is_sample,status) values ('menu','示例数据',true,'done') returning id into ds_m;
  insert into datasets(table_type,file_name,is_sample,status) values ('check','示例数据',true,'done') returning id into ds_c;
  for i in 1..30 loop
    lic := 'JY' || (13301000000000 + i * 7919)::text;
    reg := regions[1 + (i % 6)];
    insert into canteens values (lic, towns[1 + (i % 15)] || kinds[1 + (i % 6)] || '食堂', reg, true);
    for d in select g::date from generate_series('2026-06-01'::date, '2026-11-30'::date, interval '1 day') g where extract(isodow from g) < 6 and not (g >= '2026-07-10' and g < '2026-08-25') loop
      mi := (extract(year from d)*12 + extract(month from d))::int - (2026*12+6);
      q := 0.55 + (((i * 37) % 45)::numeric / 100);
      if i % 7 = 0 then q := q - mi * 0.09; end if;
      if q > 0.99 then q := 0.99; end if;
      foreach meal in array array['早餐','午餐'] loop
        insert into rec_menu(dataset_id,license,menu_date,meal,dish) values (ds_m, lic, d, meal, dishes[1 + floor(random()*8)::int]);
        if random() < q + 0.08 then
          insert into rec_retention(dataset_id,license,sample_at,destroy_at,meal,dish) values (ds_r, lic, d + time '11:30', d + time '11:30' + case when random() < q + 0.1 then interval '49 hours' else interval '30 hours' end, meal, dishes[1 + floor(random()*8)::int]);
        end if;
      end loop;
      if random() < q + 0.05 then insert into rec_disinfection(dataset_id,license,start_at,duration_min) values (ds_d, lic, d + time '06:00', 30 + floor(random()*30)); end if;
      if random() < q + 0.1 then
        for mi in 1..2 loop
          prod := products[1 + floor(random()*12)::int];
          sup := case when random() < 0.6 then reg || '鲜达农产品配送有限公司' when random() < 0.7 then '浙江绿源食品供应链有限公司' else '本地联合粮油商行' end;
          insert into rec_invoice(dataset_id,license,delivered_on,order_no,supplier,product) values (ds_i, lic, d, 'PS' || to_char(d,'YYYYMMDD') || i || mi, sup, prod);
          if random() < q then insert into rec_trace(dataset_id,license,record_date,food_name,quantity) values (ds_t, lic, d, prod, (10 + floor(random()*40))::text || 'kg'); end if;
        end loop;
      end if;
      if random() < (1 - q) * 0.25 then
        insert into rec_temp_alert(dataset_id,license,alert_at,reading,handling,handled,duration_min) values (ds_a, lic, d + time '10:15', (26 + floor(random()*8))::text || '℃ / ' || (70 + floor(random()*20))::text || '%', case when random() < q then '已处置' else '未处置' end, null, 10 + floor(random()*80));
      end if;
    end loop;
    insert into rec_check(dataset_id,license,check_date,source,result,passed)
      select ds_c, lic, g::date + 14, (array['AI抓拍','食安抽考','监督抽检'])[1 + floor(random()*3)::int], null, random() < q + 0.15
      from generate_series('2026-06-01'::date, '2026-11-01'::date, interval '1 month') g where extract(month from g) not in (7,8);
  end loop;
  update rec_temp_alert set handled = (handling = '已处置');
  update rec_check set result = case when passed then '合格' else '发现问题' end;
  update datasets ds set row_count = case ds.table_type
    when 'retention' then (select count(*) from rec_retention) when 'invoice' then (select count(*) from rec_invoice)
    when 'temp_alert' then (select count(*) from rec_temp_alert) when 'disinfection' then (select count(*) from rec_disinfection)
    when 'trace' then (select count(*) from rec_trace) when 'menu' then (select count(*) from rec_menu) else (select count(*) from rec_check) end
  where is_sample;
  perform recompute_metrics();
end $$;
