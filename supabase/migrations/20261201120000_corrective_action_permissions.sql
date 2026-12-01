BEGIN;

-- Keep ordinary record edits available. Status, evidence and audit fields are owned by the RPC.
REVOKE UPDATE ON public.corrective_actions FROM PUBLIC, anon, authenticated;
GRANT UPDATE (description, owner_id, due_at, severity, category, immediate_action,
  root_cause, corrective_action, preventive_action) ON public.corrective_actions TO authenticated;

ALTER POLICY corrective_update ON public.corrective_actions
  USING (public.can_contribute_to_organization(organization_id)
    AND (owner_id = auth.uid() OR public.can_manage_organization(organization_id)))
  WITH CHECK (public.can_contribute_to_organization(organization_id)
    AND (owner_id = auth.uid() OR public.can_manage_organization(organization_id)));

ALTER POLICY corrective_insert ON public.corrective_actions
  WITH CHECK (public.can_contribute_to_organization(organization_id) AND created_by = auth.uid()
    AND status = 'open' AND completed_at IS NULL AND verified_at IS NULL
    AND verified_by IS NULL AND closed_at IS NULL);

-- Status events originate from the same transaction as the status change.
ALTER POLICY corrective_events_create ON public.corrective_action_events
  WITH CHECK (actor_id = auth.uid() AND public.can_contribute_to_organization(organization_id)
    AND event_type NOT IN ('started','verified','closed','reopened')
    AND EXISTS (SELECT 1 FROM public.corrective_actions a
      WHERE a.id = action_id AND a.organization_id = corrective_action_events.organization_id));

CREATE OR REPLACE FUNCTION public.transition_corrective_action(
  p_action_id uuid,
  p_status text,
  p_note text DEFAULT NULL,
  p_evidence jsonb DEFAULT '[]'::jsonb
)
RETURNS public.corrective_actions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_action public.corrective_actions;
  v_event text;
BEGIN
  SELECT * INTO v_action FROM public.corrective_actions
   WHERE id = p_action_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL
    OR NOT public.can_contribute_to_organization(v_action.organization_id)
    OR (v_action.owner_id IS DISTINCT FROM auth.uid() AND NOT public.can_manage_organization(v_action.organization_id))
  THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF p_status = 'in_progress' AND v_action.status IN ('verified','closed') THEN
    RAISE EXCEPTION 'refresh the completed action before reopening it';
  END IF;
  IF v_action.status IN ('verified','closed') AND p_status = 'open'
    AND NOT public.can_manage_organization(v_action.organization_id) THEN
    RAISE EXCEPTION 'reopening requires manager' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('open','in_progress','verified','closed') THEN
    RAISE EXCEPTION 'invalid status';
  END IF;
  IF p_status = 'verified' AND NOT public.can_manage_organization(v_action.organization_id) THEN
    RAISE EXCEPTION 'verification requires manager';
  END IF;
  IF p_status IN ('verified','closed') AND jsonb_array_length(COALESCE(p_evidence, '[]'::jsonb)) = 0
     AND jsonb_array_length(v_action.evidence) = 0 THEN
    RAISE EXCEPTION 'verification evidence required';
  END IF;
  v_event := CASE p_status
    WHEN 'open' THEN 'reopened' WHEN 'in_progress' THEN 'started'
    WHEN 'verified' THEN 'verified' ELSE 'closed' END;
  UPDATE public.corrective_actions SET
    status = p_status,
    evidence = evidence || COALESCE(p_evidence, '[]'::jsonb),
    completed_at = CASE WHEN p_status IN ('verified','closed') THEN now() ELSE NULL END,
    verified_at = CASE WHEN p_status = 'verified' THEN now() WHEN p_status = 'open' THEN NULL ELSE verified_at END,
    verified_by = CASE WHEN p_status = 'verified' THEN auth.uid() WHEN p_status = 'open' THEN NULL ELSE verified_by END,
    closed_at = CASE WHEN p_status = 'closed' THEN now() ELSE NULL END,
    updated_at = now()
   WHERE id = p_action_id RETURNING * INTO v_action;
  INSERT INTO public.corrective_action_events (
    organization_id, action_id, event_type, note, payload, actor_id
  ) VALUES (
    v_action.organization_id, v_action.id, v_event, nullif(trim(p_note), ''),
    jsonb_build_object('status', p_status, 'evidence', COALESCE(p_evidence, '[]'::jsonb)),
    auth.uid()
  );
  UPDATE public.unified_inbox_items SET
    status = CASE WHEN p_status IN ('verified','closed') THEN 'resolved' WHEN p_status = 'open' THEN 'open' ELSE status END,
    resolved_at = CASE WHEN p_status IN ('verified','closed') THEN now() WHEN p_status = 'open' THEN NULL ELSE resolved_at END,
    updated_at = now()
   WHERE organization_id = v_action.organization_id
     AND source_table = 'corrective_actions' AND source_id = v_action.id;
  RETURN v_action;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_corrective_action(uuid,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_corrective_action(uuid,text,text,jsonb) TO authenticated;

COMMIT;
