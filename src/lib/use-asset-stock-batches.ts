import { useCallback, useEffect, useRef, useState } from "react";
import {
  decodeStockBatches,
  type StockBatchPayload,
  type StockBatchReview,
} from "@/lib/asset-stock-batches";
import { supabase } from "@/integrations/supabase/haccora-client";

export function useAssetStockBatches(assetId: string, scopeKey: string) {
  const [data, setData] = useState<StockBatchReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const lock = useRef(false);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setData(null);
    setError("");
    try {
      if (!scopeKey) throw new Error("Scope unavailable");
      const result = await (supabase as any).rpc("get_asset_stock_batches", { p_asset: assetId });
      if (result.error) throw result.error;
      const decoded = decodeStockBatches(result.data, assetId);
      if (request === generation.current) setData(decoded);
    } catch {
      if (request === generation.current)
        setError(
          "Product-linked batch evidence is unavailable. The managed batch feature may not be deployed.",
        );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [assetId, scopeKey]);
  useEffect(() => {
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);
  const save = async (payload: StockBatchPayload) => {
    if (!data?.canCreate || data.assetId !== assetId || loading || lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    const request = generation.current;
    try {
      const result = await (supabase as any).rpc("create_asset_stock_batch", {
        ...payload,
        p_asset: assetId,
      });
      if (result.error || result.data !== payload.p_request) throw new Error("Unconfirmed");
      return request === generation.current;
    } catch {
      if (request === generation.current)
        setError("Batch save not confirmed. Retry the same request; do not create a second batch.");
      return false;
    } finally {
      lock.current = false;
      if (request === generation.current) setBusy(false);
    }
  };
  return { data, loading, busy, error, load, save };
}
