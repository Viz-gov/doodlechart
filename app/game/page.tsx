"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useGameStore } from "@/store/useGameStore";
import { addSavedDrawing, getSavedDrawings, updateSavedDrawing } from "@/lib/storage";
import Link from "next/link";
import TradingViewWidget from "@/components/tv/TradingViewWidget";
import { useBinanceSecondSampler } from "@/lib/streams/useBinanceSecondSampler";
import { useAccount } from "wagmi";
import { useRouter, useSearchParams } from "next/navigation";

export default function GamePage() {
  const { token, timeframe, penThickness } = useGameStore();
  const { address } = useAccount();
  const router = useRouter();
  const searchParams = useSearchParams();
  const storageKey = useMemo(
    () => (address ? `dc_saved_drawings_${address}` : `dc_saved_drawings_guest`),
    [address]
  );
  const [phase, setPhase] = useState<"idle" | "countdown" | "drawing" | "waiting" | "comparing" | "done">("idle");
  const [countdown, setCountdown] = useState<number>(3);
  const [saved, setSaved] = useState<boolean>(false);
  const [gallery, setGallery] = useState<ReturnType<typeof getSavedDrawings>>([]);
  const drawExportRef = useRef<any>(null);
  const [selectedSavedId, setSelectedSavedId] = useState<string | null>(null);
  
  // New state for prediction comparison
  const [waitCountdown, setWaitCountdown] = useState<number>(60);
  const [capturedDrawing, setCapturedDrawing] = useState<{ dataUrl: string; timestamp: number } | null>(null);
  const [priceData, setPriceData] = useState<{ t: number; price: number }[]>([]);
  const [comparisonResult, setComparisonResult] = useState<{ accuracy: number; direction: string } | null>(null);
  
  // Drawing price data interfaces
  interface DrawingPricePoint {
    t: number;     // timestamp (relative to drawing start)
    price: number; // normalized price (0-1 range, then scaled)
    volume?: number; // optional volume based on drawing pressure/speed
  }
  
  // Price data stream
  const { samples: priceSamples, reset: resetPriceData } = useBinanceSecondSampler("BTCUSDT", phase === "waiting" || phase === "comparing");

  // Load existing saved drawings when wallet/storage key changes
  useEffect(() => {
    setGallery(getSavedDrawings(storageKey));
  }, [storageKey]);

  // Auto-open saved drawing if deep linked via ?openSavedId=
  useEffect(() => {
    const openId = searchParams?.get("openSavedId");
    if (openId && gallery.some((g) => g.id === openId)) {
      setSelectedSavedId(openId);
      // Clean the URL
      try { router.replace("/game"); } catch {}
    }
  }, [searchParams, gallery, router]);

  // Add this debug effect to monitor the price samples directly
  useEffect(() => {
    console.log("=== BINANCE WEBSOCKET DEBUG ===");
    console.log("Price samples from hook:", priceSamples.length, "samples");
    console.log("Hook enabled:", phase === "waiting" || phase === "comparing");
    if (priceSamples.length > 0) {
      console.log("Latest sample:", priceSamples[priceSamples.length - 1]);
      console.log("All samples:", priceSamples);
    } else {
      console.log("No price samples received yet");
    }
  }, [priceSamples, phase]);

  // Update the price data capture logic
  useEffect(() => {
    if (phase === "waiting") {
      console.log("=== PRICE DATA COLLECTION ===");
      console.log("Waiting phase - priceSamples length:", priceSamples.length);
      // Always update priceData when we have samples, regardless of phase
      if (priceSamples.length > 0) {
        console.log("New price samples received:", priceSamples.length, "total samples");
        console.log("Latest price:", `$${priceSamples[priceSamples.length - 1]?.price.toFixed(2)}`);
        console.log("Price range:", {
          min: `$${Math.min(...priceSamples.map(p => p.price)).toFixed(2)}`,
          max: `$${Math.max(...priceSamples.map(p => p.price)).toFixed(2)}`
        });
        setPriceData([...priceSamples]);
      }
    }
  }, [phase, priceSamples]);

  // Add this debug effect to monitor price data
  useEffect(() => {
    console.log("Price data changed:", priceData.length, "samples");
    if (priceData.length > 0) {
      console.log("First price:", priceData[0].price, "Last price:", priceData[priceData.length - 1].price);
    }
  }, [priceData]);

  // Add fallback mechanism for when no price data is received
  useEffect(() => {
    if (phase === "waiting" && priceData.length === 0) {
      const fallbackTimer = setTimeout(() => {
        console.log("No real price data received, creating mock data for testing");
        
      }, 5000); // 5 seconds fallback (faster for testing)
      
      return () => clearTimeout(fallbackTimer);
    }
  }, [phase, priceData.length]);

  // If user opened from notification and the saved item has no accuracy yet, compute via REST fallback
  useEffect(() => {
    (async () => {
      if (!selectedSavedId) return;
      const item = gallery.find((g) => g.id === selectedSavedId);
      if (!item) return;
      if (typeof item.accuracy === "number") return;
      if (!item.drawingPriceData || item.drawingPriceData.length === 0) return;
      // Wait at least ~60s after drawing timestamp
      const elapsed = Date.now() - item.timestamp;
      if (elapsed < 55_000) return;
      try {
        const series = await fetchBinanceAggPrices(item.timestamp, 60);
        if (series.length > 0) {
          const comparison = compareDataStreams(item.drawingPriceData as any, series);
          const resultDirection = `${comparison.drawingDirection} vs ${comparison.priceDirection}`;
          const updated = updateSavedDrawing(storageKey, item.id, {
            accuracy: comparison.accuracy,
            direction: resultDirection,
          });
          setGallery(updated as any);
        }
      } catch {}
    })();
  }, [selectedSavedId, gallery, storageKey]);
  
  // Fix the comparison effect (lines 38-66)
  useEffect(() => {
    console.log("Effect triggered - phase:", phase, "capturedDrawing:", !!capturedDrawing, "priceData length:", priceData.length);
    
    if (phase === "comparing" && capturedDrawing && priceData.length > 0) {
      console.log("COMPARING.....");
      
      // Get the drawing price data from the saved drawing
      const savedDrawing = gallery.find(d => d.id === capturedDrawing.timestamp.toString());
      const drawingPriceData = savedDrawing?.drawingPriceData || [];
      
      console.log("=== DATA COMPARISON ===");
      console.log("Drawing price data:", drawingPriceData);
      console.log("Actual BTC USD price data:", priceData);
      
      // Log side-by-side comparison
      console.log("=== SIDE-BY-SIDE COMPARISON ===");
      const maxLength = Math.max(drawingPriceData.length, priceData.length);
      for (let i = 0; i < Math.min(maxLength, 10); i++) { // Show first 10 points
        const drawingPoint = drawingPriceData[i];
        const pricePoint = priceData[i];
        console.log(`Point ${i}:`, {
          drawing: drawingPoint ? `$${drawingPoint.price.toFixed(2)} (t: ${drawingPoint.t})` : 'N/A',
          actual: pricePoint ? `$${pricePoint.price.toFixed(2)} (t: ${new Date(pricePoint.t).toLocaleTimeString()})` : 'N/A'
        });
      }
      
      // Log summary statistics
      console.log("=== SUMMARY STATISTICS ===");
      if (drawingPriceData.length > 0) {
        const drawingPrices = drawingPriceData.map(p => p.price);
        const drawingMin = Math.min(...drawingPrices);
        const drawingMax = Math.max(...drawingPrices);
        const drawingRange = drawingMax - drawingMin;
        console.log("Drawing data:", {
          points: drawingPriceData.length,
          min: `$${drawingMin.toFixed(2)}`,
          max: `$${drawingMax.toFixed(2)}`,
          range: `$${drawingRange.toFixed(2)}`,
          direction: drawingMax > drawingMin ? 'UP' : drawingMax < drawingMin ? 'DOWN' : 'FLAT'
        });
      }
      
      if (priceData.length > 0) {
        const actualPrices = priceData.map(p => p.price);
        const actualMin = Math.min(...actualPrices);
        const actualMax = Math.max(...actualPrices);
        const actualRange = actualMax - actualMin;
        console.log("Actual BTC data:", {
          points: priceData.length,
          min: `$${actualMin.toFixed(2)}`,
          max: `$${actualMax.toFixed(2)}`,
          range: `$${actualRange.toFixed(2)}`,
          direction: actualMax > actualMin ? 'UP' : actualMax < actualMin ? 'DOWN' : 'FLAT'
        });
      }
      
      // Compare the two data streams
      const comparison = compareDataStreams(drawingPriceData, priceData);
      
      console.log("Comparison result:", comparison);
      
      const resultDirection = `${comparison.drawingDirection} vs ${comparison.priceDirection}`;
      setComparisonResult({
        accuracy: comparison.accuracy,
        direction: resultDirection,
      });

      // Persist accuracy and direction to saved drawing
      try {
        const id = capturedDrawing.timestamp.toString();
        const updated = updateSavedDrawing(storageKey, id, {
          accuracy: comparison.accuracy,
          direction: resultDirection,
        });
        setGallery(updated as any);
      } catch {}

      // Show notification with score
      (async () => {
        try {
          if (typeof window !== "undefined" && "Notification" in window) {
            if (Notification.permission === "default") {
              await Notification.requestPermission();
            }
            if (Notification.permission === "granted") {
              const reg = await navigator.serviceWorker?.ready;
              const id = capturedDrawing.timestamp.toString();
              const title = "Your drawing was scored";
              const body = `Accuracy: ${comparison.accuracy}% (${resultDirection})`;
              reg?.showNotification(title, {
                body,
                icon: "/icon.png",
                data: { openSavedId: id },
                tag: `score-${id}`,
              });
            }
          }
        } catch {}
      })();

      setPhase("done");
    }
  }, [phase, capturedDrawing, priceData, gallery]);
  // Manage countdown -> drawing phases
  function handleStart() {
    setSaved(false);
    setPhase("countdown");
    let c = 3;
    setCountdown(c);
    const id = window.setInterval(() => {
      c -= 1;
      setCountdown(c);
      if (c <= 0) {
        clearInterval(id);
        setPhase("drawing");
      }
    }, 1000);
  }



  async function handleDrawFinished() {
    // Finish drawing, capture it, and start waiting period
    try {
      const el = document.getElementById("draw-canvas") as HTMLDivElement | null;
      const canvas = el?.querySelector("canvas") as HTMLCanvasElement | null;
      if (canvas) {
        const dataUrl = canvas.toDataURL("image/png");
        const rect = canvas.getBoundingClientRect();
        const timestamp = Date.now();
        
        // Extract drawing points as price data
        const drawingPoints = (canvas as any).__points as { x: number; y: number; t: number }[] | undefined;
        const drawingPriceData = convertDrawingToPriceData(drawingPoints, rect);
        
        console.log("=== DRAWING CONVERSION ===");
        console.log("Raw drawing points:", drawingPoints?.length || 0, "points");
        console.log("Canvas dimensions:", rect.width, "x", rect.height);
        console.log("Converted to price data:", drawingPriceData.length, "points");
        
        // Log first few converted points
        if (drawingPriceData.length > 0) {
          console.log("First 5 converted points:");
          drawingPriceData.slice(0, 5).forEach((point, i) => {
            console.log(`  ${i}: $${point.price.toFixed(2)} (t: ${point.t}ms, vol: ${point.volume?.toFixed(4) || 'N/A'})`);
          });
        }
        
        // Capture drawing for comparison
        setCapturedDrawing({ dataUrl, timestamp });
        
        // Save to gallery
        const id = `${timestamp}`;
        const item = {
          id,
          timestamp,
          dataUrl,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          token,
          timeframe,
          drawingPriceData, // Add the price data
        };
        const next = addSavedDrawing(storageKey, item);
        setGallery(next);
        
        // Start 1-minute waiting period
        setPhase("waiting");
        setWaitCountdown(60);
        resetPriceData(); // Clear previous price data
        
        // Start countdown timer
        const timer = setInterval(() => {
          setWaitCountdown((prev) => {
            if (prev <= 1) {
              clearInterval(timer);
              setPhase("comparing");
              return 0;
            }
            return prev - 1;
          });
        }, 1000);

        // Schedule a local notification at ETA if supported (Notification Triggers)
        try {
          if (typeof window !== "undefined" && "Notification" in window) {
            if (Notification.permission === "default") {
              await Notification.requestPermission();
            }
            const AnyWin = window as any;
            if (Notification.permission === "granted" && AnyWin?.TimestampTrigger) {
              const reg = await navigator.serviceWorker?.ready;
              const eta = Date.now() + 61_000;
              reg?.showNotification("Your score is ready", {
                body: "Tap to view your score",
                tag: `scheduled-${id}`,
                data: { openSavedId: id },
                showTrigger: new AnyWin.TimestampTrigger(eta),
                icon: "/icon.png",
              } as any);
            }
          }
        } catch {}
      }
    } catch {}
    setSaved(true);
  }
  // Fetch Binance aggregated trades and consolidate into per-second price series
  async function fetchBinanceAggPrices(startMs: number, durationSec: number): Promise<{ t: number; price: number }[]> {
    const symbol = "BTCUSDT";
    const endMs = startMs + durationSec * 1000;
    let fromId: number | undefined = undefined;
    const all: any[] = [];
    for (let i = 0; i < 6; i++) {
      const url = new URL("https://api.binance.com/api/v3/aggTrades");
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("startTime", String(startMs));
      url.searchParams.set("endTime", String(endMs));
      url.searchParams.set("limit", "1000");
      if (fromId != null) url.searchParams.set("fromId", String(fromId));
      const res = await fetch(url.toString());
      if (!res.ok) break;
      const arr = await res.json();
      if (!Array.isArray(arr) || arr.length === 0) break;
      all.push(...arr);
      fromId = (arr[arr.length - 1]?.a || 0) + 1;
      const lastT = arr[arr.length - 1]?.T || 0;
      if (lastT >= endMs) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    const bySec = new Map<number, number>();
    for (const t of all) {
      const ts = Math.floor((t.T as number) / 1000) * 1000;
      const price = parseFloat(t.p as string);
      if (!Number.isFinite(price)) continue;
      bySec.set(ts, price);
    }
    const out: { t: number; price: number }[] = [];
    let lastPrice: number | undefined = undefined;
    for (let t = Math.floor(startMs / 1000) * 1000; t <= endMs; t += 1000) {
      const p = bySec.get(t);
      if (p != null) lastPrice = p;
      if (lastPrice != null) out.push({ t, price: lastPrice });
    }
    return out;
  }

  // Helper to read export from DrawCanvas via DOM element
  function exportDrawPath() {
    const el = document.getElementById("draw-canvas") as any;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const points = (el as any).__points as { x: number; y: number; t: number }[] | undefined;
    if (!points) return null;
    return { width: rect.width, height: rect.height, durationSeconds: 10, points };
  }

  // Inject simple bridge to fetch draw points when timer ends
  function onTimerEndBridge() {
    const exported = exportDrawPath();
    drawExportRef.current = exported;
    handleDrawFinished();
  }

  // Convert drawing points to normalized values (0..1), where 1 = top of canvas
  function convertDrawingToPriceData(
    points: { x: number; y: number; t: number }[] | undefined, 
    rect: DOMRect
  ): DrawingPricePoint[] {
    if (!points || points.length === 0) return [];
    
    // Normalize Y coordinates to price range (inverted because Y=0 is top)
    const normalizedPoints = points.map(point => {
      // Convert Y coordinate to price (0-1 range, inverted)
      const normalizedY = Math.max(0, Math.min(1, 1 - (point.y / rect.height)));
      
      // Calculate volume based on drawing speed (time between points)
      const volume = calculateVolume(point, points);
      
      return {
        t: point.t * 1000, // Convert to milliseconds
        price: normalizedY, // store normalized 0..1
        volume: volume
      };
    });
    
    return normalizedPoints;
  }

  // Calculate volume based on drawing speed
  function calculateVolume(
    currentPoint: { x: number; y: number; t: number }, 
    allPoints: { x: number; y: number; t: number }[]
  ): number {
    const currentIndex = allPoints.indexOf(currentPoint);
    if (currentIndex === 0) return 0.001; // Default volume for first point
    
    const prevPoint = allPoints[currentIndex - 1];
    const timeDiff = currentPoint.t - prevPoint.t;
    const distance = Math.sqrt(
      Math.pow(currentPoint.x - prevPoint.x, 2) + 
      Math.pow(currentPoint.y - prevPoint.y, 2)
    );
    
    // Volume based on speed (distance/time) - faster drawing = higher volume
    const speed = distance / (timeDiff || 0.001);
    return Math.min(0.1, Math.max(0.001, speed * 0.01)); // Cap between 0.001 and 0.1
  }

  // Compare using post-scale (normalize drawing 0..1, scale to actual min/max), resampled to 60 seconds
  function compareDataStreams(
    drawingData: DrawingPricePoint[],
    priceData: { t: number; price: number }[]
  ): { accuracy: number; drawingDirection: string; priceDirection: string } {
    if (drawingData.length === 0 || priceData.length === 0) {
      return { accuracy: 0, drawingDirection: "unknown", priceDirection: "unknown" };
    }

    // Ensure drawing is normalized (0..1) even for older saved drawings in dollars
    const maxDrawing = Math.max(...drawingData.map((d) => d.price));
    const minDrawing = Math.min(...drawingData.map((d) => d.price));
    const looksDollar = maxDrawing > 2; // heuristic
    const normalizedDrawing: { t: number; value: number }[] = looksDollar
      ? drawingData.map((d) => ({ t: d.t, value: (d.price - minDrawing) / Math.max(1e-9, maxDrawing - minDrawing) }))
      : drawingData.map((d) => ({ t: d.t, value: Math.max(0, Math.min(1, d.price)) }));

    // Build actual price series
    const actual: { t: number; value: number }[] = priceData.map((p) => ({ t: p.t, value: p.price }));

    // Resample both to 60 equally spaced points in time
    const N = 60;
    const drawing60 = resampleValuesByTime(normalizedDrawing, N);
    const actual60 = resampleValuesByTime(actual, N);

    // Post-scale drawing (0..1) to actual min/max window
    const actualMin = Math.min(...actual60);
    const actualMax = Math.max(...actual60);
    const actualRange = Math.max(1e-9, actualMax - actualMin);
    const drawingScaled = drawing60.map((v) => actualMin + v * actualRange);

    // Direction
    const drawingDirection = drawingScaled[drawingScaled.length - 1] - drawingScaled[0] > 0 ? "up"
      : drawingScaled[drawingScaled.length - 1] - drawingScaled[0] < 0 ? "down" : "flat";
    const priceDirection = actual60[actual60.length - 1] - actual60[0] > 0 ? "up"
      : actual60[actual60.length - 1] - actual60[0] < 0 ? "down" : "flat";

    // Movement similarity via normalized MAE
    let mae = 0;
    for (let i = 0; i < N; i++) {
      mae += Math.abs(drawingScaled[i] - actual60[i]) / actualRange;
    }
    const maeNorm = mae / N; // 0..1
    const movementScore = Math.round(Math.max(0, Math.min(100, (1 - maeNorm) * 100)));

    const directionScore = drawingDirection === priceDirection ? 100 : (drawingDirection === "flat" || priceDirection === "flat") ? 50 : 0;
    const accuracy = Math.round((movementScore + directionScore) / 2);

    return { accuracy, drawingDirection, priceDirection };
  }

  // Calculate similarity between drawing and actual price movements
  function calculatePriceMovementSimilarity(
    drawingData: DrawingPricePoint[], 
    priceData: { t: number; price: number }[]
  ): number {
    // Normalize both datasets to same length and time range
    const normalizedDrawing = normalizeDataForComparison(drawingData);
    const normalizedPrice = normalizeDataForComparison(priceData);
    
    if (normalizedDrawing.length === 0 || normalizedPrice.length === 0) return 0;
    
    // Calculate correlation coefficient
    const correlation = calculateCorrelation(normalizedDrawing, normalizedPrice);
    return Math.max(0, Math.round(correlation * 100));
  }

  // Normalize data for comparison
  function normalizeDataForComparison(data: { price: number }[]): number[] {
    if (data.length === 0) return [];
    
    const prices = data.map(d => d.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min;
    
    if (range === 0) return prices.map(() => 0.5);
    
    return prices.map(price => (price - min) / range);
  }

  // Calculate correlation coefficient
  function calculateCorrelation(data1: number[], data2: number[]): number {
    const n = Math.min(data1.length, data2.length);
    if (n === 0) return 0;
    
    const mean1 = data1.slice(0, n).reduce((a, b) => a + b, 0) / n;
    const mean2 = data2.slice(0, n).reduce((a, b) => a + b, 0) / n;
    
    let numerator = 0;
    let sumSq1 = 0;
    let sumSq2 = 0;
    
    for (let i = 0; i < n; i++) {
      const diff1 = data1[i] - mean1;
      const diff2 = data2[i] - mean2;
      numerator += diff1 * diff2;
      sumSq1 += diff1 * diff1;
      sumSq2 += diff2 * diff2;
    }
    
    const denominator = Math.sqrt(sumSq1 * sumSq2);
    return denominator === 0 ? 0 : numerator / denominator;
  }

  // Utility: resample series to N points based on their time (linear interpolation)
  function resampleValuesByTime(points: { t: number; value: number }[], n: number): number[] {
    if (!points || points.length === 0) return Array(n).fill(0);
    const sorted = [...points].sort((a, b) => a.t - b.t);
    const start = sorted[0].t;
    const end = sorted[sorted.length - 1].t;
    const span = Math.max(1, end - start);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const target = start + (span * i) / (n - 1);
      // find bracket
      let j = 1;
      while (j < sorted.length && sorted[j].t < target) j++;
      const p2 = sorted[j] || sorted[sorted.length - 1];
      const p1 = sorted[j - 1] || sorted[0];
      const seg = Math.max(1e-9, p2.t - p1.t);
      const alpha = Math.max(0, Math.min(1, (target - p1.t) / seg));
      out.push(p1.value + (p2.value - p1.value) * alpha);
    }
    return out;
  }

  // Simple drawing direction analysis (placeholder - in real implementation, use image analysis)
  function analyzeDrawingDirection(dataUrl: string): "up" | "down" | "flat" {
    // This is a simplified placeholder. In a real implementation, you would:
    // 1. Load the image data
    // 2. Analyze the drawing path or visual elements
    // 3. Determine if it suggests upward, downward, or flat movement
    // For now, we'll return a random direction for demonstration
    const random = Math.random();
    if (random < 0.33) return "up";
    if (random < 0.66) return "down";
    return "flat";
  }

  return (
    <main style={{ padding: 16, maxWidth: 960, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <Link href="/" style={{ opacity: 0.8 }}>← Back</Link>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {phase === "countdown" && (
            <div style={{ fontSize: 24, fontWeight: "bold", color: "#22c55e" }}>
              Get ready: {countdown}
            </div>
          )}
          {phase === "drawing" && (
            <div style={{ fontSize: 18, fontWeight: "bold", color: "#22c55e" }}>
              Draw your prediction!
            </div>
          )}
          {phase === "waiting" && (
            <div style={{ fontSize: 18, fontWeight: "bold", color: "#f59e0b" }}>
              Waiting: {waitCountdown}s
            </div>
          )}
          {phase === "comparing" && (
            <div style={{ fontSize: 18, fontWeight: "bold", color: "#3b82f6" }}>
              Analyzing...
            </div>
          )}
          {phase === "done" && comparisonResult && (
            <div style={{ fontSize: 18, fontWeight: "bold", color: comparisonResult.accuracy > 50 ? "#22c55e" : "#ef4444" }}>
              Accuracy: {comparisonResult.accuracy}% ({comparisonResult.direction})
            </div>
          )}
        </div>
      </div>

      <section style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 12 }}>
          <div id="tv-chart" style={{ position: "relative", width: "100%", height: 320, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <TradingViewWidget symbol="CRYPTO:BTCUSD" interval="1" />
            {phase === "waiting" && (
              <div style={{ 
                position: "absolute", 
                top: 0, 
                left: 0, 
                right: 0, 
                bottom: 0, 
                background: "rgba(0,0,0,0.7)", 
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center",
                fontSize: 24,
                fontWeight: "bold",
                color: "#f59e0b"
              }}>
                Watching price movement... {waitCountdown}s
              </div>
            )}
          </div>
          <div style={{ position: "relative", width: "100%", height: 320, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden" }}>
            {phase === "idle" && (
              <div style={{ 
                position: "absolute", 
                inset: 0, 
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center",
                flexDirection: "column",
                gap: 16
              }}>
                <div style={{ fontSize: 18, fontWeight: "bold", textAlign: "center" }}>
                  Ready to predict Bitcoin price?
                </div>
                <button 
                  onClick={handleStart}
                  style={{
                    padding: "12px 24px",
                    background: "#22c55e",
                    color: "black",
                    border: "none",
                    borderRadius: 8,
                    fontWeight: "bold",
                    cursor: "pointer",
                    fontSize: 16
                  }}
                >
                  Start Prediction
                </button>
              </div>
            )}
            {phase === "drawing" && (
              <>
                <div id="draw-canvas" style={{ position: "absolute", inset: 0 }} />
                <InternalDraw thickness={penThickness} onTimerEnd={onTimerEndBridge} />
              </>
            )}
            {phase === "waiting" && capturedDrawing && (
              <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <img src={capturedDrawing.dataUrl} alt="Your prediction" style={{ maxWidth: "90%", maxHeight: "90%", borderRadius: 8 }} />
              </div>
            )}
            {phase === "comparing" && (
              <div style={{ 
                position: "absolute", 
                inset: 0, 
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center",
                background: "rgba(0,0,0,0.8)",
                fontSize: 18,
                fontWeight: "bold",
                color: "#3b82f6"
              }}>
                Analyzing your prediction...
              </div>
            )}
            <SideDraw
              thickness={6}
              onSaved={(itemList) => {
                setGallery(itemList);
              }}
              token={token}
              timeframe={timeframe}
            />
          </div>
        </div>

        {/* Comparison Results */}
        {phase === "done" && comparisonResult && (
          <div style={{ 
            padding: 16, 
            background: "rgba(255,255,255,0.05)", 
            borderRadius: 12, 
            border: "1px solid rgba(255,255,255,0.1)",
            marginTop: 12
          }}>
            <h3 style={{ marginBottom: 12, color: comparisonResult.accuracy > 50 ? "#22c55e" : "#ef4444" }}>
              Prediction Results
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <h4 style={{ marginBottom: 8, opacity: 0.8 }}>Your Drawing</h4>
                {capturedDrawing && (
                  <img src={capturedDrawing.dataUrl} alt="Your prediction" style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(255,255,255,0.1)" }} />
                )}
              </div>
              <div>
                <h4 style={{ marginBottom: 8, opacity: 0.8 }}>Actual Price Movement</h4>
                <div style={{ padding: 16, background: "rgba(0,0,0,0.3)", borderRadius: 8 }}>
                  <div style={{ fontSize: 14, marginBottom: 8 }}>
                    Direction: {comparisonResult.direction.split(" vs ")[1]}
                  </div>
                  <div style={{ fontSize: 14, marginBottom: 8 }}>
                    Accuracy: {comparisonResult.accuracy}%
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.6 }}>
                    Price data points: {priceData.length}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <MiniSeriesChart data={priceData} height={160} />
                  </div>
                </div>
              </div>
            </div>
            <button 
              onClick={() => {
                setPhase("idle");
                setCapturedDrawing(null);
                setPriceData([]);
                setComparisonResult(null);
                setWaitCountdown(60);
              }}
              style={{
                marginTop: 16,
                padding: "8px 16px",
                background: "#22c55e",
                color: "black",
                border: "none",
                borderRadius: 8,
                fontWeight: "bold",
                cursor: "pointer"
              }}
            >
              Try Again
            </button>
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <h3 style={{ marginBottom: 8 }}>Saved drawings</h3>
          <SavedGallery 
            items={gallery} 
            onClickItem={(id) => setSelectedSavedId(id)}
          />
        </div>

        {selectedSavedId && (
          <SavedDetailsModal 
            item={gallery.find(g => g.id === selectedSavedId) as any}
            onClose={() => setSelectedSavedId(null)}
          />
        )}
      </section>
    </main>
  );
}

const btnStyle: React.CSSProperties = {
  padding: "10px 16px",
  background: "#22c55e",
  color: "black",
  borderRadius: 8,
  fontWeight: 700,
};

// Mount DrawCanvas inside the #draw-canvas div, and expose points via element property
function InternalDraw({ thickness, onTimerEnd, disabled = false }: { thickness: number; onTimerEnd: () => void; disabled?: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [remaining, setRemaining] = useState<number>(10);
  useEffect(() => {
    const el = document.getElementById("draw-canvas") as HTMLDivElement | null;
    if (!el) return;
    const c = document.createElement("canvas");
    c.style.width = "100%";
    c.style.height = "100%";
    c.style.position = "absolute";
    c.style.inset = "0";
    c.style.zIndex = "30";
    el.appendChild(c);

    // basic pointer drawing
    const ctx = c.getContext("2d")!;
    let drawing = false;
    let start = performance.now();
    (c as any).__points = [] as { x: number; y: number; t: number }[];

    const drawGrid = () => {
      const rect = c.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      const gridColor = "rgba(242,242,242,0.06)"; // TradingView-like subtle grid
      const strongColor = "rgba(242,242,242,0.12)";
      const minorStep = Math.max(8, Math.round(width / 24));
      const majorEvery = 4; // every 4 minor lines -> stronger
      ctx.save();
      ctx.beginPath();
      // vertical lines
      for (let x = 0, i = 0; x <= width; x += minorStep, i++) {
        ctx.strokeStyle = i % majorEvery === 0 ? strongColor : gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      // horizontal lines
      for (let y = 0, j = 0; y <= height; y += minorStep, j++) {
        ctx.strokeStyle = j % majorEvery === 0 ? strongColor : gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    };

    const resize = () => {
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(rect.width * dpr);
      c.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.clearRect(0, 0, c.width, c.height);
      drawGrid();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(c);
    resize();

    const appendPointAndDraw = (x: number, y: number, t: number) => {
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = thickness;
      const pts = (c as any).__points as { x: number; y: number; t: number }[];
      const last = pts[pts.length - 1];
      const minDx = 0.25; // enforce function: x must increase (no vertical/backwards)
      if (!last) {
        pts.push({ x, y, t });
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y);
        ctx.stroke();
        return true;
      }
      if (x <= last.x + minDx) {
        // ignore vertical/backwards moves to keep y as a function of x
        return false;
      }
      pts.push({ x, y, t });
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      return true;
    };

    const toPoint = (ev: PointerEvent) => {
      const rect = c.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    const down = (ev: PointerEvent) => {
      // Only respond to primary button
      if (ev.button !== 0) return;
      if (disabled) return; // Don't allow drawing if disabled
      if ((performance.now() - start) / 1000 >= 10) return; // locked after 10s
      c.setPointerCapture(ev.pointerId);
      drawing = true;
      const p = toPoint(ev);
      const t = Math.min(10, (performance.now() - start) / 1000);
      appendPointAndDraw(p.x, p.y, t);
    };
    const move = (ev: PointerEvent) => {
      if (!drawing) return;
      const p = toPoint(ev);
      const t = Math.min(10, (performance.now() - start) / 1000);
      appendPointAndDraw(p.x, p.y, t);
    };
    const up = (ev: PointerEvent) => {
      if (!drawing) return;
      drawing = false;
      const p = toPoint(ev);
      const t = Math.min(10, (performance.now() - start) / 1000);
      appendPointAndDraw(p.x, p.y, t);
    };

    c.addEventListener("pointerdown", down, { passive: true } as any);
    c.addEventListener("pointermove", move, { passive: true } as any);
    c.addEventListener("pointerup", up, { passive: true } as any);
    c.addEventListener("pointerleave", up, { passive: true } as any);

    // 10s timer + UI remaining updater
    setRemaining(10);
    const timer = window.setTimeout(() => {
      onTimerEnd();
    }, 10_000);
    const tick = window.setInterval(() => {
      const secs = Math.max(0, 10 - (performance.now() - start) / 1000);
      setRemaining(secs);
    }, 100);

    return () => {
      clearTimeout(timer);
      clearInterval(tick);
      observer.disconnect();
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointerleave", up);
      try { el.removeChild(c); } catch {}
    };
  }, [thickness, onTimerEnd]);

  return (
    <div style={{ position: "absolute", top: 8, right: 8, background: "rgba(0,0,0,0.5)", borderRadius: 8, padding: "4px 8px", fontWeight: 700 }}>
      {Math.ceil(remaining)}s
    </div>
  );
}

function SavedGallery({ items, onClickItem }: { items: { id: string; timestamp: number; dataUrl: string; width: number; height: number; accuracy?: number; direction?: string }[]; onClickItem?: (id: string) => void }) {
  if (!items || items.length === 0) {
    return <div style={{ opacity: 0.7 }}>No drawings yet.</div>;
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12 }}>
      {items
        .slice()
        .sort((a, b) => b.timestamp - a.timestamp)
        .map((it) => (
          <button key={it.id} onClick={() => onClickItem?.(it.id)} style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, overflow: "hidden", background: "transparent", padding: 0, cursor: "pointer", textAlign: "left" }}>
            <img src={it.dataUrl} alt="drawing" style={{ width: "100%", display: "block" }} />
            <div style={{ padding: 8, fontSize: 12, opacity: 0.8, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
              <span>{new Date(it.timestamp).toLocaleString()}</span>
              {typeof it.accuracy === "number" && (
                <span style={{ fontWeight: 700, color: it.accuracy > 50 ? "#22c55e" : "#ef4444" }}>{it.accuracy}%</span>
              )}
            </div>
          </button>
        ))}
    </div>
  );
}

function SavedDetailsModal({ item, onClose }: { item: any; onClose: () => void }) {
  if (!item) return null as any;
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
      <div style={{ width: "min(860px, 96vw)", background: "#111", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, overflow: "hidden", display: "grid", gridTemplateColumns: "1fr 0.9fr" }}>
        <div style={{ background: "#0b0b0b", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 240 }}>
          <img src={item.dataUrl} alt="drawing" style={{ maxWidth: "100%", maxHeight: 420 }} />
        </div>
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Drawing details</h3>
            <button onClick={onClose} style={{ background: "transparent", color: "white", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 8, padding: "6px 10px", cursor: "pointer" }}>Close</button>
          </div>
          <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
            <div>
              <span style={{ opacity: 0.7 }}>Timestamp:</span> {new Date(item.timestamp).toLocaleString()}
            </div>
            {typeof item.accuracy === "number" && (
              <div>
                <span style={{ opacity: 0.7 }}>Accuracy:</span> <span style={{ fontWeight: 700, color: item.accuracy > 50 ? "#22c55e" : "#ef4444" }}>{item.accuracy}%</span>
              </div>
            )}
            {item.direction && (
              <div>
                <span style={{ opacity: 0.7 }}>Direction:</span> {item.direction}
              </div>
            )}
            {item.token && (
              <div>
                <span style={{ opacity: 0.7 }}>Token:</span> {item.token}
              </div>
            )}
            {item.timeframe && (
              <div>
                <span style={{ opacity: 0.7 }}>Timeframe:</span> {item.timeframe}
              </div>
            )}
            <div>
              <span style={{ opacity: 0.7 }}>Size:</span> {item.width}×{item.height}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


function MiniSeriesChart({ data, height = 160 }: { data: { t: number; price: number }[]; height?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const parent = c.parentElement as HTMLElement | null;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    const draw = () => {
      const rect = parent?.getBoundingClientRect();
      const width = Math.max(1, Math.floor((rect?.width || 320)));
      const h = height;
      const dpr = window.devicePixelRatio || 1;
      c.style.width = width + "px";
      c.style.height = h + "px";
      c.width = Math.floor(width * dpr);
      c.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, h);

      // grid
      const gridColor = "rgba(242,242,242,0.06)";
      const strongColor = "rgba(242,242,242,0.12)";
      const minorStep = Math.max(8, Math.round(width / 24));
      const majorEvery = 4;
      for (let x = 0, i = 0; x <= width; x += minorStep, i++) {
        ctx.strokeStyle = i % majorEvery === 0 ? strongColor : gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0, j = 0; y <= h; y += minorStep, j++) {
        ctx.strokeStyle = j % majorEvery === 0 ? strongColor : gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // series
      const series = data && data.length > 0 ? data : [];
      if (series.length < 2) return;
      const prices = series.map((p) => p.price);
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      const range = Math.max(1e-9, max - min);
      const stepX = width / Math.max(1, series.length - 1);
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < series.length; i++) {
        const x = i * stepX;
        const y = h - ((series[i].price - min) / range) * h;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const ro = new ResizeObserver(() => draw());
    if (parent) ro.observe(parent);
    draw();
    return () => ro.disconnect();
  }, [data, height]);

  return <canvas ref={canvasRef} />;
}

function SideDraw({ thickness = 6, onSaved, token, timeframe }: { thickness?: number; onSaved?: (items: { id: string; timestamp: number; dataUrl: string; width: number; height: number }[]) => void; token?: string; timeframe?: string }) {
  const [isReady, setIsReady] = useState(false);
  // Bridge current storageKey for inner event handler
  const { address } = useAccount();
  const storageKey = useMemo(
    () => (address ? `dc_saved_drawings_${address}` : `dc_saved_drawings_guest`),
    [address]
  );
  useEffect(() => {
    const el = document.getElementById("side-draw") as HTMLDivElement | null;
    if (!el) return;
    const c = document.createElement("canvas");
    c.style.width = "100%";
    c.style.height = "100%";
    c.style.position = "absolute";
    c.style.inset = "0";
    el.appendChild(c);

    const ctx = c.getContext("2d")!;
    let drawing = false;

    const drawGrid = () => {
      const rect = c.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      const gridColor = "rgba(242,242,242,0.06)";
      const strongColor = "rgba(242,242,242,0.12)";
      const minorStep = Math.max(8, Math.round(width / 24));
      const majorEvery = 4;
      ctx.save();
      // vertical lines
      for (let x = 0, i = 0; x <= width; x += minorStep, i++) {
        ctx.strokeStyle = i % majorEvery === 0 ? strongColor : gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      // horizontal lines
      for (let y = 0, j = 0; y <= height; y += minorStep, j++) {
        ctx.strokeStyle = j % majorEvery === 0 ? strongColor : gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    };

    const resize = () => {
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(rect.width * dpr);
      c.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.clearRect(0, 0, c.width, c.height);
      drawGrid();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    resize();
    setIsReady(true);

    const toPoint = (ev: PointerEvent) => {
      const rect = c.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };
    const drawLine = (x: number, y: number) => {
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = thickness;
      const last = (ctx as any)._lastPoint as { x: number; y: number } | undefined;
      const minDx = 0.25;
      if (!last) {
        (ctx as any)._lastPoint = { x, y };
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y);
        ctx.stroke();
        return;
      }
      if (x <= last.x + minDx) {
        return; // block vertical/backward strokes in side canvas too
      }
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      (ctx as any)._lastPoint = { x, y };
    };
    const down = (ev: PointerEvent) => {
      if (ev.button !== 0) return;
      c.setPointerCapture(ev.pointerId);
      drawing = true;
      const p = toPoint(ev);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      drawLine(p.x, p.y);
    };
    const move = (ev: PointerEvent) => {
      if (!drawing) return;
      const p = toPoint(ev);
      drawLine(p.x, p.y);
    };
    const up = (ev: PointerEvent) => {
      if (!drawing) return;
      drawing = false;
      const p = toPoint(ev);
      drawLine(p.x, p.y);
      (ctx as any)._lastPoint = undefined;
    };
    c.addEventListener("pointerdown", down, { passive: true } as any);
    c.addEventListener("pointermove", move, { passive: true } as any);
    c.addEventListener("pointerup", up, { passive: true } as any);
    c.addEventListener("pointerleave", up, { passive: true } as any);

    // Add Save button overlay
    const saveBtn = document.createElement("button");
    saveBtn.textContent = "Save";
    Object.assign(saveBtn.style, {
      position: "absolute",
      right: "8px",
      bottom: "8px",
      padding: "6px 10px",
      borderRadius: "8px",
      border: "1px solid rgba(255,255,255,0.2)",
      background: "rgba(0,0,0,0.6)",
      color: "white",
      fontWeight: "700",
      cursor: "pointer",
      zIndex: "10",
    } as CSSStyleDeclaration);
    el.appendChild(saveBtn);

    saveBtn.onclick = () => {
      try {
        const dataUrl = c.toDataURL("image/png");
        const rect = c.getBoundingClientRect();
        const id = `${Date.now()}`;
        const item = {
          id,
          timestamp: Date.now(),
          dataUrl,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          token,
          timeframe,
        } as any;
        const next = addSavedDrawing(storageKey, item);
        onSaved?.(next as any);
      } catch {}
    };

    return () => {
      ro.disconnect();
      c.removeEventListener("pointerdown", down as any);
      c.removeEventListener("pointermove", move as any);
      c.removeEventListener("pointerup", up as any);
      c.removeEventListener("pointerleave", up as any);
      try { el.removeChild(c); } catch {}
      try { el.removeChild(saveBtn); } catch {}
    };
  }, [thickness, onSaved, token, timeframe, storageKey]);

  return null;
}



