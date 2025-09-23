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
  const fallbackTimerRef = useRef<number | null>(null);
  const [useFallback, setUseFallback] = useState(false);

  // Fallback function to fetch price via alternative APIs
  const fetchPriceFallback = async () => {
    try {
      // Try CoinGecko API first (free, no API key required)
      const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd`);
      const data = await response.json();
      if (data && data.bitcoin && data.bitcoin.usd) {
        const price = data.bitcoin.usd;
        console.log("CoinGecko price fetched:", price);
        lastPriceRef.current = price;
        return;
      }
    } catch (error) {
      console.log("CoinGecko API failed, trying alternative...");
    }

    try {
      // Fallback to CoinCap API
      const response = await fetch(`https://api.coincap.io/v2/assets/bitcoin`);
      const data = await response.json();
      if (data && data.data && data.data.priceUsd) {
        const price = parseFloat(data.data.priceUsd);
        console.log("CoinCap price fetched:", price);
        lastPriceRef.current = price;
        return;
      }
    } catch (error) {
      console.log("CoinCap API failed, trying alternative...");
    }

    try {
      // Final fallback to CryptoCompare API
      const response = await fetch(`https://min-api.cryptocompare.com/data/price?fsym=BTC&tsyms=USD`);
      const data = await response.json();
      if (data && data.USD) {
        const price = data.USD;
        console.log("CryptoCompare price fetched:", price);
        lastPriceRef.current = price;
        return;
      }
    } catch (error) {
      console.error("All price APIs failed:", error);
    }
  };

  useEffect(() => {
    console.log("=== BINANCE WEBSOCKET HOOK ===");
    console.log("Hook enabled:", enabled, "Symbol:", symbol);
    
    if (!enabled) {
      console.log("WebSocket disabled, cleaning up...");
      // cleanup
      if (wsRef.current) {
        try { wsRef.current.close(); } catch {}
      }
      wsRef.current = null;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (fallbackTimerRef.current) {
        clearInterval(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      return;
    }

    // Since Binance is blocked in this region, use fallback mode immediately
    console.log("Using fallback mode due to regional restrictions");
    setUseFallback(true);

    // Try WebSocket first (will likely fail due to regional restrictions)
    const stream = symbol.toLowerCase() + "@trade"; // trade stream
    const wsUrl = `wss://stream.binance.com:9443/ws/${stream}`;
    console.log("Attempting WebSocket connection:", wsUrl);
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log("WebSocket connected successfully");
      setUseFallback(false);
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      console.log("WebSocket failed, using fallback mode");
      setUseFallback(true);
    };

    ws.onclose = (event) => {
      console.log("WebSocket closed:", event.code, event.reason);
      console.log("Using fallback mode");
      setUseFallback(true);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data as string);
        console.log("WebSocket message received:", msg);
        // price is in msg.p (string)
        if (msg && msg.p) {
          const price = parseFloat(msg.p);
          console.log("Price extracted:", price);
          lastPriceRef.current = price;
        }
      } catch (error) {
        console.error("Error parsing WebSocket message:", error);
      }
    };

    // Start fallback timer immediately and fetch initial price
    const fallbackId = window.setInterval(() => {
      if (useFallback) {
        fetchPriceFallback();
      }
    }, 2000); // Fetch every 2 seconds as fallback
    fallbackTimerRef.current = fallbackId as unknown as number;

    // Fetch initial price immediately as fallback
    fetchPriceFallback();

    // sample once per second
    const id = window.setInterval(() => {
      const price = lastPriceRef.current;
      console.log("Timer tick - current price:", price);
      if (price != null && !Number.isNaN(price)) {
        console.log("Adding price sample:", price);
        setSamples((prev) => {
          const next = [...prev, { t: Date.now(), price }];
          console.log("Total samples now:", next.length);
          // keep last 120 seconds
          return next.slice(-120);
        });
      } else {
        console.log("No valid price to sample");
      }
    }, 1000);
    timerRef.current = id as unknown as number;

    return () => {
      console.log("Cleaning up WebSocket and timers");
      try { ws.close(); } catch {}
      clearInterval(id);
      clearInterval(fallbackId);
      wsRef.current = null;
      timerRef.current = null;
      fallbackTimerRef.current = null;
    };
  }, [symbol, enabled, useFallback]);

  const reset = () => setSamples([]);

  return { samples, reset };
}


