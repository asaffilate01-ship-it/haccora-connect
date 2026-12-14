import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/haccora-client";

export function useManualStockCapability(assetId: string, scopeKey: string, canManage: boolean) {
  const [state, setState] = useState<"checking" | "available" | "unavailable">("checking");
  useEffect(() => {
    let cancelled = false;
    setState("checking");
    if (!assetId || !scopeKey || !canManage) {
      setState("unavailable");
      return;
    }
    void (async () => {
      try {
        const result = await (supabase as any).rpc("get_asset_manual_stock_capability", {
          p_asset: assetId,
        });
        if (!cancelled) {
          setState(!result.error && result.data === true ? "available" : "unavailable");
        }
      } catch {
        if (!cancelled) setState("unavailable");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assetId, scopeKey, canManage]);
  return state;
}
