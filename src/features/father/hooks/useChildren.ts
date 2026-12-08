// src/features/father/hooks/useChildren.ts
import { useCallback, useEffect, useState } from "react";

import { BaseDirectoryRecord } from "@/shared/types";

export function useChildren(fatherEotcUid: string) {
  const [data, setData] = useState<BaseDirectoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadChildren = useCallback(
    async (silent: boolean) => {
      try {
        if (!silent) setLoading(true);
        const res = await fetch(
          `/api/father/children?fatherEotcUid=${fatherEotcUid}`
        );
        const result = await res.json();
        if (result.success) {
          setData(result.children);
        } else {
          setError(result.error);
        }
      } catch {
        setError("የመረብ ግንኙነት ችግር (Connection Error)");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [fatherEotcUid]
  );

  const refetch = useCallback(() => loadChildren(false), [loadChildren]);
  // Refresh data without toggling `loading`. The Father dashboard swaps the
  // whole panel for a loading overlay while `loading` is true, which would
  // unmount the registration form (and its success screen).
  const refreshQuietly = useCallback(() => loadChildren(true), [loadChildren]);

  useEffect(() => {
    if (fatherEotcUid) loadChildren(false);
  }, [fatherEotcUid, loadChildren]);

  return { data, loading, error, refetch, refreshQuietly };
}
