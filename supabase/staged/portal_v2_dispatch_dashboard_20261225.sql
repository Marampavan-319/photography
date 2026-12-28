create or replace function public.photo_pricing_settings_v2() returns jsonb language sql stable security invoker set search_path='' as $$select jsonb_build_object('gstRate',0.12,'paymentMode','test_only','estimatedDispatch','4-5 business days')$$;
-- Snapshot the currently displayed dispatch estimate for existing and future orders.
alter table public.photo_v2_orders add column if not exists estimated_dispatch text not null default (public.photo_pricing_settings_v2()->>'estimatedDispatch');
create or replace function photography_private.admin_dashboard_stats_v2() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not photography_private.staff() then raise exception 'Admin access required' using errcode='42501';end if;
 with orders as (
 select * from public.photo_v2_orders where lower(customer_email) not like '%@mindful.demo'),
 payout_counts as (
 select count(*) filter(where p.status in ('requested','processing')) as pending from photography_private.ambassador_payouts_v2 p join public.photo_ambassadors a on a.user_id=p.ambassador_id)
 select jsonb_build_object(
 'customers',(select count(*) from public.photo_profiles p where lower(p.email) not like '%@mindful.demo' and not exists(select 1 from public.photo_v2_staff s where s.user_id=p.id) and not exists(select 1 from public.photo_ambassadors a where a.user_id=p.id)),
 'orders',(select count(*) from orders),
 'ambassadors',(select count(*) from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id where lower(p.email) not like '%@mindful.demo'),
 'pendingApplications',(select count(*) from public.photo_applications where status='Pending'),
 'products',(select count(*) from public.photo_catalogue_entities where kind='product' and metadata<>'{}'::jsonb),
 'combos',(select count(*) from public.photo_catalogue_entities where kind='combo_collection' and metadata<>'{}'::jsonb),
 'manufacturers',(select count(*) from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id where s.role='manufacturer' and s.active and p.active),
 'confirmedRevenue',(select coalesce(sum(subtotal+gst),0) from orders where payment_status='Confirmed'),
 'pendingCustomerPayments',(select count(*) from orders where payment_status='Pending'),
 'pendingAmbassadorPayouts',(select pending from payout_counts),
 'deliveredOrders',(select count(*) from orders where stage=8),
 'stockUnits',(select coalesce(sum(stock),0) from public.photo_v2_inventory),
 'stockMovements',(select count(*) from public.photo_v2_stock_history)
 ) into result;
 return result;
end$$;
revoke all on function photography_private.admin_dashboard_stats_v2() from public,anon,authenticated;
grant execute on function photography_private.admin_dashboard_stats_v2() to authenticated;
create or replace function public.photo_admin_dashboard_stats_v2() returns jsonb language sql stable security invoker set search_path='' as $$select photography_private.admin_dashboard_stats_v2()$$;
revoke all on function public.photo_admin_dashboard_stats_v2() from public,anon;
grant execute on function public.photo_admin_dashboard_stats_v2() to authenticated;