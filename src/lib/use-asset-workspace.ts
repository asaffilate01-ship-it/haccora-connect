import { useCallback, useEffect, useRef, useState } from "react";
import {
  decodeAssetWorkspace,
  isAssetWorkspaceId,
  type AssetWorkspace,
} from "@/lib/asset-workspace";
import { supabase } from "@/integrations/supabase/haccora-client";

export function useAssetWorkspace(assetId: string, scopeKey: string) {
  const [data, setData] = useState<AssetWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const lock = useRef(false);
  const load = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setData(null);
    setError("");
    try {
      if (!scopeKey || !isAssetWorkspaceId(assetId)) throw new Error("Asset scope unavailable");
      const result = await (supabase as any).rpc("get_asset_workspace", { p_asset: assetId });
      if (result.error) throw result.error;
      const decoded = decodeAssetWorkspace(result.data, assetId);
      if (current === request.current) setData(decoded);
    } catch {
      if (current === request.current) {
        setError("Asset assignments and daily checks unavailable. Refresh before relying on them.");
      }
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [assetId, scopeKey]);
  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
    };
  }, [load]);

  const mutate = async (
    action:
      | "link_asset_workspace_item"
      | "unlink_asset_workspace_item"
      | "record_asset_day_check"
      | "create_asset_cleaning_method"
      | "create_asset_contents"
      | "create_asset_manual_stock",
    args: Record<string, unknown>,
    success: string,
  ) => {
    if (!data || data.assetId !== assetId || loading || lock.current) return false;
    if (action === "record_asset_day_check" ? !data.canRecord : !data.canManage) return false;
    lock.current = true;
    const current = request.current;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await (supabase as any).rpc(action, { ...args, p_asset: assetId });
      if (result.error || !isAssetWorkspaceId(result.data)) throw new Error("Write not confirmed");
      if (current !== request.current) return false;
      setNotice(success);
      await load();
      return true;
    } catch {
      if (current === request.current) {
        await load();
        setError("The change was not confirmed. Review refreshed evidence before retrying.");
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { data, loading, busy, error, notice, load, mutate };
}
