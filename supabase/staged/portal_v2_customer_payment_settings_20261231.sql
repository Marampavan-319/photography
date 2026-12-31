-- Pavan account: customer-owned UPI identifiers and recorded payment-status time.
-- No card PAN, CVV, PIN, bank credentials or gateway tokens are collected here.
alter table public.photo_customer_state
  add column if not exists saved_upi_ids text[] not null default '{}'::text[]
  check (
    cardinality(saved_upi_ids) <= 10
    and array_position(saved_upi_ids,null) is null
    and (cardinality(saved_upi_ids)=0 or array_to_string(saved_upi_ids,';') ~ '^[a-z0-9._-]{1,100}@[a-z0-9._-]{2,40}(;[a-z0-9._-]{1,100}@[a-z0-9._-]{2,40})*$')
  );

alter table public.photo_v2_orders add column if not exists payment_status_updated_at timestamptz;
create or replace function photography_private.record_payment_status_time_v2()
returns trigger language plpgsql set search_path='' as $$
begin
  if TG_OP='INSERT' then
    new.payment_status_updated_at := new.created_at;
  elsif new.payment_status is distinct from old.payment_status then
    new.payment_status_updated_at := clock_timestamp();
  else
    new.payment_status_updated_at := old.payment_status_updated_at;
  end if;
  return new;
end;
$$;
revoke all on function photography_private.record_payment_status_time_v2() from public,anon,authenticated;
create trigger photo_payment_status_time_v2
before insert or update of payment_status,payment_status_updated_at on public.photo_v2_orders
for each row execute function photography_private.record_payment_status_time_v2();
