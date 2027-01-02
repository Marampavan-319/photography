begin;
alter table public.photo_v2_reviews
 add column order_id uuid references public.photo_v2_orders(id) on delete cascade,
 add column item_index integer check(item_index>0),
 add column variant text not null default '',
 add column updated_at timestamptz not null default now();
alter table public.photo_v2_reviews drop constraint photo_v2_reviews_user_id_product_id_key;
alter table public.photo_v2_reviews add constraint photo_review_purchase_line unique(order_id,item_index);
create index photo_v2_reviews_product_feed on public.photo_v2_reviews(product_id,created_at desc,id) where published;
create index photo_v2_reviews_owner on public.photo_v2_reviews(user_id);
grant select(variant,updated_at) on public.photo_v2_reviews to anon,authenticated;
-- Retire the previous open-ended submission path; old clients fail safely.
revoke execute on function public.photo_submit_review_v2(text,integer,text,text,text) from public,anon,authenticated;
revoke execute on function photography_private.submit_review_v2(text,integer,text,text,text) from public,anon,authenticated;
create function photography_private.review_variant_v2(item jsonb) returns text
language sql immutable set search_path='' as $$
 select left(concat_ws(' / ',nullif(item->'options'->>'Size',''),nullif(item->'options'->>'Photo Capacity',''),nullif(item->'options'->>'Edition',''),nullif(item->'options'->>'Upgrade','')),200)
$$;
revoke all on function photography_private.review_variant_v2(jsonb) from public,anon,authenticated;

create function photography_private.my_purchase_reviews_v2() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 return coalesce((
 select jsonb_agg(jsonb_build_object('order_id',o.id,'item_index',i.idx,'product_id',i.item->>'productId',
 'product_name',i.item->>'name','variant',photography_private.review_variant_v2(i.item),
 'order_date',o.created_at,'combo_slug',i.item->>'comboSlug','combo_option_id',i.item->>'comboOptionId',
 'size',i.item->'options'->>'Size','upgrade',coalesce(i.item->'options'->>'Upgrade','')<>'',
 'review',case when r.id is not null then jsonb_build_object('id',r.id,'rating',r.rating,'comment',r.comment,'created_at',r.created_at,'updated_at',r.updated_at,'published',r.published) else null end)
 order by o.created_at desc,i.idx)
 from public.photo_v2_orders o cross join lateral jsonb_array_elements(o.items) with ordinality i(item,idx)
 left join public.photo_v2_reviews r on r.order_id=o.id and r.item_index=i.idx and r.user_id=auth.uid()
 where o.customer_id=auth.uid() and o.stage=8 and o.payment_status='Confirmed'
 and lower(coalesce(o.order_status,'')) not in ('cancelled','canceled','returned')
 and exists(select 1 from public.photo_catalogue_entities e where e.id=i.item->>'productId')
 ),'[]'::jsonb);
end $$;
create function photography_private.save_purchase_review_v2(p_order uuid,p_item integer,p_rating integer,p_comment text) returns uuid
language plpgsql security definer set search_path='' as $$
declare selected_item jsonb; reviewer text; saved uuid;
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 if p_item is null or p_item<1 or p_rating is null or p_rating not between 1 and 5 or length(trim(coalesce(p_comment,''))) not between 3 and 2000 then raise exception 'Invalid review' using errcode='22023';end if;
 select o.items->(p_item-1) into selected_item from public.photo_v2_orders o
 where o.id=p_order and o.customer_id=auth.uid() and o.stage=8 and o.payment_status='Confirmed'
 and lower(coalesce(o.order_status,'')) not in ('cancelled','canceled','returned') for share;
 if selected_item is null or not exists(select 1 from public.photo_catalogue_entities e where e.id=selected_item->>'productId') then raise exception 'Only delivered and paid purchases can be reviewed' using errcode='42501';end if;
 select left(coalesce(nullif(trim(name),''),'Customer'),100) into reviewer from public.photo_profiles where id=auth.uid();
 insert into public.photo_v2_reviews (user_id,product_id,order_id,item_index,variant,author,city,rating,comment,verified,published)
 values(auth.uid(),selected_item->>'productId',p_order,p_item,photography_private.review_variant_v2(selected_item),reviewer,'',p_rating,trim(p_comment),true,true)
 on conflict(order_id,item_index) do update set rating=excluded.rating,comment=excluded.comment,updated_at=now() where photo_v2_reviews.user_id=auth.uid()
 returning id into saved;
 if saved is null then raise exception 'Review access denied' using errcode='42501';end if;
 return saved;
end $$;
create function photography_private.delete_purchase_review_v2(p_review uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 delete from public.photo_v2_reviews where id=p_review and user_id=auth.uid() and order_id is not null;
 if not found then raise exception 'Review not found' using errcode='42501';end if;
 return true;
end $$;
create function public.photo_my_purchase_reviews_v2() returns jsonb language sql security invoker set search_path='' as $$select photography_private.my_purchase_reviews_v2()$$;
create function public.photo_save_purchase_review_v2(p_order uuid,p_item integer,p_rating integer,p_comment text) returns uuid language sql security invoker set search_path='' as $$select photography_private.save_purchase_review_v2(p_order,p_item,p_rating,p_comment)$$;
create function public.photo_delete_purchase_review_v2(p_review uuid) returns boolean language sql security invoker set search_path='' as $$select photography_private.delete_purchase_review_v2(p_review)$$;
revoke all on function photography_private.my_purchase_reviews_v2(), photography_private.save_purchase_review_v2(uuid,integer,integer,text), photography_private.delete_purchase_review_v2(uuid), public.photo_my_purchase_reviews_v2(), public.photo_save_purchase_review_v2(uuid,integer,integer,text), public.photo_delete_purchase_review_v2(uuid) from public,anon;
grant execute on function photography_private.my_purchase_reviews_v2(), photography_private.save_purchase_review_v2(uuid,integer,integer,text), photography_private.delete_purchase_review_v2(uuid), public.photo_my_purchase_reviews_v2(), public.photo_save_purchase_review_v2(uuid,integer,integer,text), public.photo_delete_purchase_review_v2(uuid) to authenticated;
commit;
