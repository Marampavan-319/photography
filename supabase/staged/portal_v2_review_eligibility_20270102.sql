begin;
create or replace function photography_private.my_purchase_reviews_v2() returns jsonb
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
 where o.customer_id=auth.uid() and (o.payment_status='Confirmed' and lower(coalesce(o.order_status,'')) not in ('cancelled','canceled') or lower(coalesce(o.order_status,''))='returned' and o.payment_status='Refunded')
 and exists(select 1 from public.photo_catalogue_entities e where e.id=i.item->>'productId')
 ),'[]'::jsonb);
end $$;
create or replace function photography_private.save_purchase_review_v2(p_order uuid,p_item integer,p_rating integer,p_comment text) returns uuid
language plpgsql security definer set search_path='' as $$
declare selected_item jsonb; reviewer text; saved uuid;
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 if p_item is null or p_item<1 or p_rating is null or p_rating not between 1 and 5 or length(trim(coalesce(p_comment,''))) not between 3 and 2000 then raise exception 'Invalid review' using errcode='22023';end if;
 select o.items->(p_item-1) into selected_item from public.photo_v2_orders o
 where o.id=p_order and o.customer_id=auth.uid() and (o.payment_status='Confirmed' and lower(coalesce(o.order_status,'')) not in ('cancelled','canceled') or lower(coalesce(o.order_status,''))='returned' and o.payment_status='Refunded') for share;
 if selected_item is null or not exists(select 1 from public.photo_catalogue_entities e where e.id=selected_item->>'productId') then raise exception 'Only confirmed or returned purchases can be reviewed' using errcode='42501';end if;
 select left(coalesce(nullif(trim(name),''),'Customer'),100) into reviewer from public.photo_profiles where id=auth.uid();
 insert into public.photo_v2_reviews (user_id,product_id,order_id,item_index,variant,author,city,rating,comment,verified,published)
 values(auth.uid(),selected_item->>'productId',p_order,p_item,photography_private.review_variant_v2(selected_item),reviewer,'',p_rating,trim(p_comment),true,true)
 on conflict(order_id,item_index) do update set rating=excluded.rating,comment=excluded.comment,updated_at=now() where photo_v2_reviews.user_id=auth.uid()
 returning id into saved;
 if saved is null then raise exception 'Review access denied' using errcode='42501';end if;
 return saved;
end $$;

commit;
