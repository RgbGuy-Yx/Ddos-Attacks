"use client";

import type { Layer, Range, Snapshot } from "@ddos/shared";
import { useCallback, useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
/** Temporary: Phase 3 replaces polling with server-sent events. */
const REFRESH_MS = 120_000;
const WARMING_UP_RETRY_MS = 5_000;

type State =
  | { status: "loading" }
  | { status: "warming_up" }
  | { status: "error"; message: string }
  | { status: "ready"; snapshot: Snapshot };

const LOADING: State = { status: "loading" };

export function useSnapshot(layer: Layer, range: Range) {
  const key = `${layer}:${range}`;
  // The key stops one selection's data from showing under another.
  const [stored, setStored] = useState<{ key: string; state: State }>({ key, state: LOADING });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(): Promise<void> {
      let delay = REFRESH_MS;
      try {
        const response = await fetch(`${API_URL}/api/snapshot?layer=${layer}&range=${range}`, {
          signal: controller.signal,
        });
        const body: unknown = await response.json().catch(() => null);
        if (response.status === 503 && (body as { error?: string })?.error === "warming_up") {
          delay = WARMING_UP_RETRY_MS;
          setStored({ key, state: { status: "warming_up" } });
        } else if (!response.ok) {
          throw new Error(`The API returned HTTP ${response.status}`);
        } else {
          setStored({ key, state: { status: "ready", snapshot: body as Snapshot } });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : "Request failed";
        // A failed refresh keeps the data already on screen, marked as stale.
        setStored((previous) =>
          previous.key === key && previous.state.status === "ready"
            ? {
                key,
                state: { status: "ready", snapshot: { ...previous.state.snapshot, stale: true } },
              }
            : { key, state: { status: "error", message } },
        );
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void load(), delay);
    }

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, layer, range, attempt]);

  const retry = useCallback(() => {
    setStored({ key, state: LOADING });
    setAttempt((n) => n + 1);
  }, [key]);

  return { state: stored.key === key ? stored.state : LOADING, retry };
}
