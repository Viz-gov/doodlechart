"use client";
import { useEffect, useRef, useState } from "react";
import { pythPriceToFloat } from "@/lib/pyth";

export interface PythSample {
  t: number; // epoch ms
  price: number;
}

export function usePythHermes(feedId: string, enabled: boolean) {
  const [samples, setSamples] = useState<PythSample[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const lastPriceRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || !feedId) {
      if (wsRef.current) {
        try { wsRef.current.close(); } catch {}
      }
      wsRef.current = null;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const ws = new WebSocket("wss://hermes.pyth.network/ws");
    wsRef.current = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "subscribe", ids: [feedId] }));
    };
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string);
        // messages contain an array of updates; normalized payloads may vary; support common shape
        // Expect structure: { type: 'price_update', updates: [{ price: { price, expo, publish_time }, id }] }
        const updates = msg.updates || msg.parsed || [];
        if (Array.isArray(updates)) {
          for (const u of updates) {
            const id = u.id || u.price?.id || u.product_id;
            if (!id || id.toLowerCase() !== feedId.toLowerCase()) continue;
            const p = u.price || u.parsed?.price || u;
            if (!p) continue;
            const priceNum = pythPriceToFloat(p.price, p.expo);
            if (!Number.isFinite(priceNum)) continue;
            lastPriceRef.current = priceNum;
          }
        }
      } catch {}
    };

    // sample once per second for chart/scoring
    const id = window.setInterval(() => {
      const price = lastPriceRef.current;
      if (price != null) {
        setSamples((prev) => {
          const next = [...prev, { t: Date.now(), price }];
          return next.slice(-120);
        });
      }
    }, 1000);
    timerRef.current = id as unknown as number;

    return () => {
      try { ws.close(); } catch {}
      clearInterval(id);
      wsRef.current = null;
      timerRef.current = null;
    };
  }, [feedId, enabled]);

  const reset = () => setSamples([]);
  return { samples, reset };
}


