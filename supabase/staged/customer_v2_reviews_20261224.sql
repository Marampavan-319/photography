create table public.photo_v2_reviews(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.photo_profiles(id),
 product_id text not null references public.photo_catalogue_entities(id),
 author text not null check(length(author) between 1 and 100),
 city text not null default '' check(length(city)<=100),
 rating smallint not null check(rating between 1 and 5),
 comment text not null check(length(comment) between 3 and 2000),
 verified boolean not null default false,
 published boolean not null default true,
 created_at timestamptz not null default now(),
 unique(user_id,product_id)
);
alter table public.photo_v2_reviews enable row level security;
revoke all on public.photo_v2_reviews from public,anon,authenticated;
grant select(id,product_id,author,city,rating,comment,verified,created_at) on public.photo_v2_reviews to anon,authenticated;
create policy published_v2_reviews on public.photo_v2_reviews for select to anon,authenticated using(published);
create or replace function photography_private.submit_review_v2(p_product text,p_rating integer,p_comment text,p_author text,p_city text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare owner uuid:=auth.uid(); record public.photo_v2_reviews%rowtype; is_verified boolean;
begin
 if not photography_private.active_customer_only_v2() then raise exception 'Customer access required' using errcode='42501';end if;
 if p_rating not between 1 and 5 or length(trim(coalesce(p_comment,''))) not between 3 and 2000 or length(trim(coalesce(p_author,''))) not between 1 and 100 or length(coalesce(p_city,''))>100 then raise exception 'Invalid review' using errcode='22023';end if;
 if not exists(select 1 from public.photo_catalogue_entities e where e.id=p_product) then raise exception 'Unknown product' using errcode='22023';end if;
 select exists(select 1 from public.photo_v2_orders o cross join lateral jsonb_array_elements(o.items) i(value) where o.customer_id=owner and o.stage=8 and o.payment_status='Confirmed' and i.value->>'productId'=p_product) into is_verified;
 insert into public.photo_v2_reviews(user_id,product_id,author,city,rating,comment,verified,published)
 values(owner,p_product,trim(p_author),trim(coalesce(p_city,'')),p_rating,trim(p_comment),is_verified,true)
 on conflict(user_id,product_id) do update set author=excluded.author,city=excluded.city,rating=excluded.rating,comment=excluded.comment,verified=excluded.verified,created_at=now()
 returning * into record;
 return jsonb_build_object('id',record.id,'product_id',record.product_id,'author',record.author,'city',record.city,'rating',record.rating,'comment',record.comment,'verified',record.verified,'created_at',record.created_at);
end $function$;
revoke all on function photography_private.submit_review_v2(text,integer,text,text,text) from public,anon;
grant execute on function photography_private.submit_review_v2(text,integer,text,text,text) to authenticated;
create or replace function public.photo_submit_review_v2(p_product text,p_rating integer,p_comment text,p_author text,p_city text)
returns jsonb language sql security invoker set search_path=''
as $function$select photography_private.submit_review_v2(p_product,p_rating,p_comment,p_author,p_city)$function$;
revoke all on function public.photo_submit_review_v2(text,integer,text,text,text) from public,anon;
grant execute on function public.photo_submit_review_v2(text,integer,text,text,text) to authenticated;