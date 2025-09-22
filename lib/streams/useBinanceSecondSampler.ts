"use client";
import { useEffect, useRef, useState } from "react";

export interface SecondSample {
  t: number; // epoch ms
  price: number;
}

export function useBinanceSecondSampler(symbol: string, enabled: boolean) {
  const [samples, setSamples] = useState<SecondSample[]>([]);
  const lastPriceRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      // cleanup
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

    const stream = symbol.toLowerCase() + "@trade"; // trade stream
    const wsUrl = `wss://stream.binance.com:9443/ws/${stream}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string);
        // price is in msg.p (string)
        if (msg && msg.p) {
          lastPriceRef.current = parseFloat(msg.p);
        }
      } catch {}
    };

    // sample once per second
    const id = window.setInterval(() => {
      const price = lastPriceRef.current;
      if (price != null && !Number.isNaN(price)) {
        setSamples((prev) => {
          const next = [...prev, { t: Date.now(), price }];
          // keep last 120 seconds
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
  }, [symbol, enabled]);

  const reset = () => setSamples([]);

  return { samples, reset };
}


