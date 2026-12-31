-- Persistent production transition history (Pavan gateway mode).
-- Existing stage_history remains the current-path milestone map.
alter table public.photo_v2_orders
  add column if not exists stage_events jsonb not null default '[]'::jsonb;

create or replace function photography_private.record_order_stage_event_v2()
returns trigger language plpgsql set search_path = '' as $$
declare
  event_time timestamptz := clock_timestamp();
  prior_events jsonb;
  initial_history jsonb;
begin
  if TG_OP = 'INSERT' then
    -- New orders record placement using the database's original creation time.
    new.stage_events := jsonb_build_array(jsonb_build_object(
      'kind','placed','toStage',0,'at',new.created_at));
    return new;
  end if;
  -- Do not allow a caller to replace the append-only event log.
  new.stage_events := old.stage_events;
  if new.stage is not distinct from old.stage then return new; end if;
  prior_events := coalesce(old.stage_events,'[]'::jsonb);
  if jsonb_array_length(prior_events) = 0 then
    -- Preserve recorded legacy milestones; never invent missing transition times.
    initial_history := coalesce(old.stage_history,'{}'::jsonb);
    if not initial_history ? '0' then
      initial_history := initial_history || jsonb_build_object('0',old.created_at);
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
      'kind',case when key='0' then 'placed' else 'recorded' end,
      'toStage',key::integer,'at',value) order by key::integer),'[]'::jsonb)
      into prior_events
      from jsonb_each_text(initial_history)
      where key ~ '^[0-8]$' and value is not null;
  end if;
  new.stage_events := prior_events || jsonb_build_array(jsonb_build_object(
    'kind',case when new.stage > old.stage then 'advance' else 'revert' end,
    'fromStage',old.stage,'toStage',new.stage,'at',event_time));
  -- Refresh the target milestone on revert as well as advance. Old arrival times
  -- remain in the immutable events, with their original direction and timestamp.
  new.stage_history := coalesce(new.stage_history,'{}'::jsonb)
    || jsonb_build_object(new.stage::text,event_time);
  return new;
end;
$$;
revoke all on function photography_private.record_order_stage_event_v2() from public, anon, authenticated;
create trigger photo_order_stage_event_v2
before insert or update of stage, stage_events on public.photo_v2_orders
for each row execute function photography_private.record_order_stage_event_v2();
