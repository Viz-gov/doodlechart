"use client";
import { useEffect, useRef, useState } from "react";
import { useGameStore } from "@/store/useGameStore";
import { addSavedDrawing, getSavedDrawings } from "@/lib/storage";
import Link from "next/link";
import TradingViewWidget from "@/components/tv/TradingViewWidget";

export default function GamePage() {
  const { token, timeframe, penThickness } = useGameStore();
  const [phase, setPhase] = useState<"idle" | "countdown" | "drawing" | "done">("idle");
  const [countdown, setCountdown] = useState<number>(3);
  const [saved, setSaved] = useState<boolean>(false);
  const [gallery, setGallery] = useState<ReturnType<typeof getSavedDrawings>>([]);
  const drawExportRef = useRef<any>(null);

  // Load existing saved drawings on first mount
  useEffect(() => {
    setGallery(getSavedDrawings("dc_saved_drawings"));
  }, []);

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

  function handleDrawFinished() {
    // Finish drawing, save the path, and stop.
    try {
      const el = document.getElementById("draw-canvas") as HTMLDivElement | null;
      const canvas = el?.querySelector("canvas") as HTMLCanvasElement | null;
      if (canvas) {
        const dataUrl = canvas.toDataURL("image/png");
        const rect = canvas.getBoundingClientRect();
        const id = `${Date.now()}`;
        const item = {
          id,
          timestamp: Date.now(),
          dataUrl,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          token,
          timeframe,
        };
        const key = "dc_saved_drawings";
        const next = addSavedDrawing(key, item);
        setGallery(next);
      }
    } catch {}
    setSaved(true);
    setPhase("done");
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

  return (
    <main style={{ padding: 16, maxWidth: 960, margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <Link href="/" style={{ opacity: 0.8 }}>← Back</Link>
      </div>

      <section style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 12 }}>
          <div id="tv-chart" style={{ position: "relative", width: "100%", height: 320, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <TradingViewWidget symbol="CRYPTO:BTCUSD" interval="1" />
          </div>
          <div style={{ position: "relative", width: "100%", height: 320, borderRadius: 12, border: "1px solid rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <div id="side-draw" style={{ position: "absolute", inset: 0 }} />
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

        <div style={{ marginTop: 12 }}>
          <h3 style={{ marginBottom: 8 }}>Saved drawings</h3>
          <SavedGallery items={gallery} />
        </div>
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
function InternalDraw({ thickness, onTimerEnd }: { thickness: number; onTimerEnd: () => void }) {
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

    const resize = () => {
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(rect.width * dpr);
      c.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.clearRect(0, 0, c.width, c.height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(c);
    resize();

    const drawLine = (x: number, y: number) => {
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = thickness;
      const pts = (c as any).__points as { x: number; y: number; t: number }[];
      const last = pts[pts.length - 1];
      if (!last) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    };

    const toPoint = (ev: PointerEvent) => {
      const rect = c.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    const down = (ev: PointerEvent) => {
      // Only respond to primary button
      if (ev.button !== 0) return;
      if ((performance.now() - start) / 1000 >= 10) return; // locked after 10s
      c.setPointerCapture(ev.pointerId);
      drawing = true;
      const p = toPoint(ev);
      const t = Math.min(10, (performance.now() - start) / 1000);
      ((c as any).__points as any).push({ ...p, t });
      drawLine(p.x, p.y);
    };
    const move = (ev: PointerEvent) => {
      if (!drawing) return;
      const p = toPoint(ev);
      const t = Math.min(10, (performance.now() - start) / 1000);
      ((c as any).__points as any).push({ ...p, t });
      drawLine(p.x, p.y);
    };
    const up = (ev: PointerEvent) => {
      if (!drawing) return;
      drawing = false;
      const p = toPoint(ev);
      const t = Math.min(10, (performance.now() - start) / 1000);
      ((c as any).__points as any).push({ ...p, t });
      drawLine(p.x, p.y);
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

function SavedGallery({ items }: { items: { id: string; timestamp: number; dataUrl: string; width: number; height: number }[] }) {
  if (!items || items.length === 0) {
    return <div style={{ opacity: 0.7 }}>No drawings yet.</div>;
  }
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12 }}>
      {items
        .slice()
        .sort((a, b) => b.timestamp - a.timestamp)
        .map((it) => (
          <div key={it.id} style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, overflow: "hidden" }}>
            <img src={it.dataUrl} alt="drawing" style={{ width: "100%", display: "block" }} />
            <div style={{ padding: 8, fontSize: 12, opacity: 0.8 }}>
              {new Date(it.timestamp).toLocaleString()}
            </div>
          </div>
        ))}
    </div>
  );
}


function SideDraw({ thickness = 6, onSaved, token, timeframe }: { thickness?: number; onSaved?: (items: { id: string; timestamp: number; dataUrl: string; width: number; height: number }[]) => void; token?: string; timeframe?: string }) {
  const [isReady, setIsReady] = useState(false);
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

    const resize = () => {
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(rect.width * dpr);
      c.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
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
      ctx.lineTo(x, y);
      ctx.stroke();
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
        const key = "dc_saved_drawings";
        const next = addSavedDrawing(key, item);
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
  }, [thickness, onSaved, token, timeframe]);

  return null;
}


