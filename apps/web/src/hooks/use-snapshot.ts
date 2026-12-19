"use client";

import type { Layer, Range, Snapshot } from "@ddos/shared";
import { useCallback, useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; snapshot: Snapshot };

export function useSnapshot(layer: Layer, range: Range) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load(): Promise<void> {
      try {
        const response = await fetch(`${API_URL}/api/snapshot?layer=${layer}&range=${range}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`The API returned HTTP ${response.status}`);
        setState({ status: "ready", snapshot: (await response.json()) as Snapshot });
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Request failed";
        setState({ status: "error", message });
      }
    }

    void load();
    return () => controller.abort();
  }, [layer, range, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
