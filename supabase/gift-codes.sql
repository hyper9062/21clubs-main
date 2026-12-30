-- 21 CLUBS — gift codes
-- Run this once on every Supabase project that hosts the g21games edge
-- function (the client project and any copy / future site). The edge function
-- itself is deployed from supabase/functions/g21games/index.ts.
--
-- VIP "level maintenance" needs no tables either: the edge derives the whole
-- journal (level-ups, monthly maintenance, downgrades, betting EXP) from
-- g21_orders (vipJournal in index.ts). It caches the EXP taken by the monthly
-- deductions in g21_users.vip_deducted so the level in the header matches the
-- VIP page; without that column the VIP pages still work, only the cached
-- header level ignores the deductions. Section 0 adds it.

-- ---------------------------------------------------------------------------
-- 0) VIP maintenance cache
-- ---------------------------------------------------------------------------
alter table public.g21_users
  add column if not exists vip_deducted numeric not null default 0;

-- ---------------------------------------------------------------------------
-- 1) gift codes
-- ---------------------------------------------------------------------------
-- g21_gift_codes already existed with one row per code and a single used_by.
-- A code is now claimable by many players, so the limits live on the code and
-- every claim is its own row.
alter table public.g21_gift_codes
  add column if not exists active boolean not null default true,
  add column if not exists recharge_required bigint not null default 0,
  add column if not exists user_limit integer not null default 0,
  add column if not exists created_by text,
  add column if not exists deactivated_at timestamptz;

create table if not exists public.g21_gift_code_claims (
  id bigserial primary key,
  code text not null references public.g21_gift_codes(code) on delete cascade,
  phone text not null,
  amount bigint not null,
  created_at timestamptz not null default now(),
  unique (code, phone)
);
create index if not exists g21_gift_code_claims_phone_idx
  on public.g21_gift_code_claims (phone);
alter table public.g21_gift_code_claims enable row level security;

-- codes issued by the old single-use redeem function keep their one claim and
-- stop at that claim instead of turning into unlimited codes
insert into public.g21_gift_code_claims (code, phone, amount, created_at)
select code, used_by, amount, coalesce(used_at, created_at, now())
  from public.g21_gift_codes
 where used_by is not null
on conflict (code, phone) do nothing;
update public.g21_gift_codes
   set user_limit = 1
 where used_by is not null and coalesce(user_limit, 0) = 0;

-- redeem: one claim per phone per code, optional deposit requirement, optional
-- user limit (0 = unlimited). The limit deactivates the code automatically.
create or replace function public.g21_redeem_gift_code(p_phone text, p_code text)
returns jsonb
language plpgsql
as $function$
declare
  v_code public.g21_gift_codes%rowtype;
  v_bal bigint;
  v_used bigint;
  v_dep bigint;
begin
  select * into v_code
    from public.g21_gift_codes
   where upper(code) = upper(btrim(p_code))
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_code.active is not true then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if exists (
    select 1 from public.g21_gift_code_claims
     where code = v_code.code and phone = p_phone
  ) then
    return jsonb_build_object('ok', false, 'error', 'used');
  end if;
  select count(*) into v_used
    from public.g21_gift_code_claims
   where code = v_code.code;
  if coalesce(v_code.user_limit, 0) > 0 and v_used >= v_code.user_limit then
    update public.g21_gift_codes
       set active = false, deactivated_at = coalesce(deactivated_at, now())
     where code = v_code.code;
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if coalesce(v_code.recharge_required, 0) > 0 then
    select coalesce(sum(amount), 0) into v_dep
      from public.g21_deposits
     where phone = p_phone and state = 1;
    if v_dep < v_code.recharge_required then
      return jsonb_build_object(
        'ok', false, 'error', 'recharge',
        'required', v_code.recharge_required, 'deposited', v_dep
      );
    end if;
  end if;
  insert into public.g21_gift_code_claims (code, phone, amount)
  values (v_code.code, p_phone, v_code.amount);
  perform public.g21_credit(p_phone, v_code.amount);
  select balance into v_bal from public.g21_wallets where phone = p_phone;
  select count(*) into v_used
    from public.g21_gift_code_claims
   where code = v_code.code;
  if coalesce(v_code.user_limit, 0) > 0 and v_used >= v_code.user_limit then
    update public.g21_gift_codes
       set active = false, deactivated_at = now()
     where code = v_code.code;
  end if;
  return jsonb_build_object('ok', true, 'amount', v_code.amount, 'balance', v_bal);
end $function$;

-- older sites were created with a single-use helper; it stays for compatibility
-- but nothing in the edge calls it any more.
