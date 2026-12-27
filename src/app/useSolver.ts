import { useCallback, useEffect, useRef } from "react";
import { SolverClient, type SolverProgressInfo } from "../workers/client";
import type { Color, Order, Solution } from "../domain/cube/types";
import { useCubeStore } from "./store";

export interface SolverHandle {
  solve(
    order: Order,
    facelets: readonly Color[],
    onProgress?: (progress: SolverProgressInfo) => void,
  ): Promise<Solution>;
}

export function useSolver(): SolverHandle {
  const clientRef = useRef<SolverClient | null>(null);
  const setSolverReady = useCubeStore((state) => state.setSolverReady);

  useEffect(() => {
    const client = new SolverClient();
    clientRef.current = client;
    const unsubscribe = client.onReadyChange((ready) => {
      setSolverReady(ready);
    });
    return () => {
      unsubscribe();
      client.terminate();
      clientRef.current = null;
      setSolverReady(false);
    };
  }, [setSolverReady]);

  const solve = useCallback(
    (
      order: Order,
      facelets: readonly Color[],
      onProgress?: (progress: SolverProgressInfo) => void,
    ) => {
      const client = clientRef.current;
      if (!client) {
        return Promise.reject(new Error("求解器尚未准备好"));
      }
      return client.solve(order, facelets, onProgress);
    },
    [],
  );

  return { solve };
}
