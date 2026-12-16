-- Managed review candidate; new writes only, no historical evidence changes.
begin;
create function public.validate_asset_schedule_measurement() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if (new.minimum_value is not null and new.minimum_value::text in ('NaN','Infinity','-Infinity'))
    or (new.maximum_value is not null and new.maximum_value::text in ('NaN','Infinity','-Infinity'))
    or ((new.minimum_value is not null or new.maximum_value is not null)
      and nullif(btrim(coalesce(new.measured_unit,'')),'') is null)
    or (new.measured_unit is not null and new.measured_unit<>btrim(new.measured_unit)) then
    raise exception 'invalid scheduled measurement definition' using errcode='22023';
  end if;
  return new;
end $$;
create trigger asset_schedule_measurement_guard before insert or update of measured_unit,minimum_value,maximum_value
on public.asset_check_schedules for each row execute function public.validate_asset_schedule_measurement();
-- Run after the existing attribution trigger, which derives authoritative tenant/site, unit defaults and outcome.
create function public.validate_asset_event_measurement() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_schedule public.asset_check_schedules%rowtype;
begin
  if new.measured_value is not null and new.measured_value::text in ('NaN','Infinity','-Infinity') then
    raise exception 'invalid equipment reading' using errcode='22023';
  end if;
  if new.schedule_id is not null then
    select * into v_schedule from public.asset_check_schedules
    where id=new.schedule_id and asset_id=new.asset_id and organization_id=new.organization_id
      and location_id is not distinct from new.location_id and active;
    if not found then raise exception 'scheduled measurement unavailable' using errcode='42501'; end if;
    if (v_schedule.minimum_value is not null and v_schedule.minimum_value::text in ('NaN','Infinity','-Infinity'))
      or (v_schedule.maximum_value is not null and v_schedule.maximum_value::text in ('NaN','Infinity','-Infinity'))
      or ((v_schedule.minimum_value is not null or v_schedule.maximum_value is not null)
        and nullif(btrim(coalesce(v_schedule.measured_unit,'')),'') is null) then
      raise exception 'invalid scheduled measurement definition' using errcode='22023';
    end if;
    if v_schedule.measured_unit is not null
      and new.measured_unit is distinct from v_schedule.measured_unit then
      raise exception 'scheduled measurement unit mismatch' using errcode='22023';
    end if;
  end if;
  return new;
end $$;
create trigger zz_asset_event_measurement_guard before insert on public.asset_events
for each row execute function public.validate_asset_event_measurement();
revoke all on function public.validate_asset_schedule_measurement(),public.validate_asset_event_measurement() from public,anon,authenticated;
commit;

