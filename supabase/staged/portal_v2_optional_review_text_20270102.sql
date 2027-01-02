begin;
alter table public.photo_v2_reviews add column title text not null default '' check(length(title)<=120);
alter table public.photo_v2_reviews drop constraint photo_v2_reviews_comment_check;
alter table public.photo_v2_reviews add constraint photo_v2_reviews_optional_comment_check check(length(comment)<=2000);
grant select(title) on public.photo_v2_reviews to anon,authenticated;
create or replace function photography_private.my_purchase_reviews_v2() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 return coalesce((
 select jsonb_agg(jsonb_build_object('order_id',o.id,'item_index',i.idx,'product_id',i.item->>'productId',
 'product_name',i.item->>'name','variant',photography_private.review_variant_v2(i.item),
 'order_date',o.created_at,'combo_slug',i.item->>'comboSlug','combo_option_id',i.item->>'comboOptionId',
 'size',i.item->'options'->>'Size','upgrade',coalesce(i.item->'options'->>'Upgrade','')<>'',
 'review',case when r.id is not null then jsonb_build_object('id',r.id,'rating',r.rating,'title',r.title,'comment',r.comment,'created_at',r.created_at,'updated_at',r.updated_at,'published',r.published) else null end)
 order by o.created_at desc,i.idx)
 from public.photo_v2_orders o cross join lateral jsonb_array_elements(o.items) with ordinality i(item,idx)
 left join public.photo_v2_reviews r on r.order_id=o.id and r.item_index=i.idx and r.user_id=auth.uid()
 where o.customer_id=auth.uid() and (o.payment_status='Confirmed' and lower(coalesce(o.order_status,'')) not in ('cancelled','canceled') or lower(coalesce(o.order_status,''))='returned' and o.payment_status='Refunded')
 and exists(select 1 from public.photo_catalogue_entities e where e.id=i.item->>'productId')
 ),'[]'::jsonb);
end $$;

create function photography_private.save_purchase_rating_review_v2(p_order uuid,p_item integer,p_rating integer,p_title text,p_comment text) returns uuid
language plpgsql security definer set search_path='' as $$
declare selected_item jsonb; reviewer text; saved uuid;
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 if p_item is null or p_item<1 or p_rating is null or p_rating not between 1 and 5 or length(trim(coalesce(p_comment,'')))>2000 or length(trim(coalesce(p_title,'')))>120 then raise exception 'Invalid review' using errcode='22023';end if;
 select o.items->(p_item-1) into selected_item from public.photo_v2_orders o
 where o.id=p_order and o.customer_id=auth.uid() and (o.payment_status='Confirmed' and lower(coalesce(o.order_status,'')) not in ('cancelled','canceled') or lower(coalesce(o.order_status,''))='returned' and o.payment_status='Refunded') for share;
 if selected_item is null or not exists(select 1 from public.photo_catalogue_entities e where e.id=selected_item->>'productId') then raise exception 'Only confirmed or returned purchases can be reviewed' using errcode='42501';end if;
 select left(coalesce(nullif(trim(name),''),'Customer'),100) into reviewer from public.photo_profiles where id=auth.uid();
 insert into public.photo_v2_reviews (user_id,product_id,order_id,item_index,variant,author,city,rating,title,comment,verified,published)
 values(auth.uid(),selected_item->>'productId',p_order,p_item,photography_private.review_variant_v2(selected_item),reviewer,'',p_rating,trim(coalesce(p_title,'')),trim(coalesce(p_comment,'')),true,true)
 on conflict(order_id,item_index) do update set rating=excluded.rating,title=case when p_title is null then photo_v2_reviews.title else excluded.title end,comment=case when p_comment is null then photo_v2_reviews.comment else excluded.comment end,updated_at=now() where photo_v2_reviews.user_id=auth.uid()
 returning id into saved;
 if saved is null then raise exception 'Review access denied' using errcode='42501';end if;
 return saved;
end $$;


create function public.photo_save_purchase_rating_review_v2(p_order uuid,p_item integer,p_rating integer,p_title text,p_comment text) returns uuid language sql security invoker set search_path='' as $$select photography_private.save_purchase_rating_review_v2(p_order,p_item,p_rating,p_title,p_comment)$$;
revoke all on function photography_private.save_purchase_rating_review_v2(uuid,integer,integer,text,text),public.photo_save_purchase_rating_review_v2(uuid,integer,integer,text,text) from public,anon;
grant execute on function photography_private.save_purchase_rating_review_v2(uuid,integer,integer,text,text),public.photo_save_purchase_rating_review_v2(uuid,integer,integer,text,text) to authenticated;
commit;
