-- Review-only increment. Requires stock ledger repair and both asset workspace candidates.
-- Create a product in the normal stock register and assign a storage target atomically.
-- A dated batch or an undated physical observation is optional; no implicit stock receipt.
begin;
create function public.create_asset_manual_stock(
  p_asset uuid,p_name text,p_unit text,p_category text,p_target numeric,
  p_actual numeric,p_expiry date,p_batch text,p_note text,p_request uuid
) returns uuid language plpgsql volatile security invoker set search_path=public,pg_temp as $manual$
declare
  v_org uuid := public.current_organization_id();
  v_site uuid := public.current_location_id();
  v_stock uuid;
  v_link uuid;
  v_name text := btrim(coalesce(p_name,''));
  v_unit text := btrim(coalesce(p_unit,''));
  v_note text := btrim(coalesce(p_note,''));
begin
  if public.asset_workspace_access(p_asset,true) is distinct from true
    or public.stock_site_access(v_org,v_site,true) is distinct from true then
    raise exception 'manual stock setup unavailable' using errcode='42501';
  end if;
  if p_request is null or char_length(v_name) not between 2 and 160
    or char_length(v_unit) not between 1 and 20 or char_length(coalesce(p_category,''))>120
    or p_target is null or not (p_target between 0 and 1000000000)
    or round(p_target,3)<>p_target
    or (p_actual is not null and (not (p_actual between 0 and 1000000000) or round(p_actual,3)<>p_actual))
    or (p_expiry is not null and (p_actual is null or p_actual<=0 or p_expiry not between date '1900-01-01' and date '2100-12-31'))
    or (p_expiry is null and char_length(btrim(coalesce(p_batch,'')))>0)
    or char_length(coalesce(p_batch,''))>160 or char_length(v_note)>2000
    or (p_actual is not null and p_expiry is null and char_length(v_note)<10) then
    raise exception 'invalid manual stock item or count evidence' using errcode='22023';
  end if;
  if p_actual is not null and public.has_org_permission(v_org,'assets.record') is distinct from true then
    raise exception 'asset recording permission required' using errcode='42501';
  end if;
  -- Serialize this entry path for the same site/product. Existing master data
  -- is never overwritten or silently merged. Other creation paths may still
  -- require separate duplicate review.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_org::text||':'||v_site::text||':'||lower(v_name),0));
  if exists (select 1 from public.stock_items s where s.organization_id=v_org
    and s.location_id=v_site and lower(btrim(s.name))=lower(v_name)) then
    raise exception 'product already exists; link the existing stock item' using errcode='23505';
  end if;
  insert into public.stock_items(organization_id,location_id,created_by,name,unit,category,qty,par)
  values(v_org,v_site,auth.uid(),v_name,v_unit,nullif(btrim(p_category),''),0,0)
  returning id into v_stock;
  v_link := public.link_asset_workspace_item(p_asset,'expected',v_stock,p_target);
  if p_actual is not null then
    if p_expiry is not null then
      perform public.create_asset_contents(p_asset,v_name,p_actual,v_unit,p_expiry,nullif(btrim(p_batch),''));
    else
      perform public.record_asset_inventory_observation(p_asset,v_link,p_actual,v_note,p_request);
    end if;
  end if;
  return v_link;
end $manual$;
revoke all on function public.create_asset_manual_stock(uuid,text,text,text,numeric,numeric,date,text,text,uuid) from public,anon;
grant execute on function public.create_asset_manual_stock(uuid,text,text,text,numeric,numeric,date,text,text,uuid) to authenticated;
-- Expose a positive setup capability, so partially deployed clients do not offer a broken form.
create function public.get_asset_manual_stock_capability(p_asset uuid)
returns boolean language sql stable security invoker set search_path=public,pg_temp as $cap$
  select public.asset_workspace_access(p_asset,true) is true
    and public.stock_site_access(public.current_organization_id(),public.current_location_id(),true) is true;
$cap$;
revoke all on function public.get_asset_manual_stock_capability(uuid) from public,anon;
grant execute on function public.get_asset_manual_stock_capability(uuid) to authenticated;
commit;
