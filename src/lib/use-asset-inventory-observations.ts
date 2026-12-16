import { useCallback, useEffect, useRef, useState } from "react";
import { assetQuantity, isAssetWorkspaceId, type AssetLink } from "@/lib/asset-workspace";
import { decodeAssetObservations, type AssetObservations } from "@/lib/asset-inventory-observation";
import { supabase } from "@/integrations/supabase/haccora-client";

export function useAssetInventoryObservations(assetId: string, scopeKey: string) {
  const [data, setData] = useState<AssetObservations | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const lock = useRef(false);
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError("");
    setData(null);
    try {
      if (!scopeKey || !isAssetWorkspaceId(assetId)) throw new Error("Asset scope unavailable");
      const result = await (supabase as any).rpc("get_asset_inventory_observations", {
        p_asset: assetId,
      });
      if (result.error) throw result.error;
      const decoded = decodeAssetObservations(result.data, assetId);
      if (current === request.current) setData(decoded);
    } catch {
      if (current === request.current) {
        setError("Physical count evidence is unavailable. Do not assume a zero count.");
      }
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [assetId, scopeKey]);

  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
      attempt.current = null;
    };
  }, [load]);

  const save = async (
    link: AssetLink,
    value: string,
    note: string,
    makeRequestId: () => string,
  ) => {
    if (!data?.canRecord || loading || lock.current || !link.active) return false;
    if (link.kind !== "expected" && link.kind !== "contents") return false;
    const count = assetQuantity(value);
    const notes = note.trim();
    if (
      count === null ||
      !link.unit?.trim() ||
      notes.length > 2000 ||
      (count !== link.quantity && notes.length < 10)
    ) {
      setError("Enter the actual count and explain any difference or unknown reference.");
      return false;
    }
    const key = JSON.stringify([assetId, link.id, count, notes]);
    if (attempt.current?.key !== key) {
      attempt.current = { key, id: makeRequestId() };
    }
    const requestId = attempt.current.id;
    if (!isAssetWorkspaceId(requestId)) {
      setError("Could not prepare a unique count reference.");
      return false;
    }
    const current = request.current;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await (supabase as any).rpc("record_asset_inventory_observation", {
        p_asset: assetId,
        p_assignment: link.id,
        p_count: count,
        p_notes: notes,
        p_request: requestId,
      });
      if (result.error || !isAssetWorkspaceId(result.data)) throw new Error("Count unconfirmed");
      if (current !== request.current) return false;
      attempt.current = null;
      setNotice("Physical count recorded. Stock balances were not changed.");
      await load();
      return true;
    } catch {
      if (current === request.current) {
        await load();
        setError(
          "Count not confirmed. Review refreshed evidence; an identical retry reuses its request.",
        );
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { data, loading, busy, error, notice, load, save };
}
