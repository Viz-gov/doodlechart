"use client";
import { useEffect, useRef, useState } from "react";

export interface DrawCanvasHandle {
  clear: () => void;
  exportPath: () => {
    width: number;
    height: number;
    durationSeconds: number;
    points: { x: number; y: number; t: number }[];
  };
}

export default function DrawCanvas({
  thickness,
  color = "#22c55e",
  durationSeconds = 10,
  onTimerEnd,
}: {
  thickness: number;
  color?: string;
  durationSeconds?: number;
  onTimerEnd?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [remaining, setRemaining] = useState<number>(durationSeconds);
  const startTimeRef = useRef<number | null>(null);
  const pointsRef = useRef<{ x: number; y: number; t: number }[]>([]);

  useEffect(() => {
    const c = canvasRef.current!;
    const resize = () => {
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.floor(rect.width * dpr);
      c.height = Math.floor(rect.height * dpr);
      const ctx = c.getContext("2d")!;
      ctx.scale(dpr, dpr);
      // redraw path
      redraw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(c);
    resize();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setRemaining(durationSeconds);
    startTimeRef.current = performance.now();
    const id = window.setInterval(() => {
      const elapsed = (performance.now() - (startTimeRef.current || 0)) / 1000;
      const left = Math.max(0, durationSeconds - elapsed);
      setRemaining(left);
      if (left <= 0) {
        clearInterval(id);
        isDrawingRef.current = false;
        onTimerEnd?.();
      }
    }, 50);
    return () => clearInterval(id);
  }, [durationSeconds, onTimerEnd]);

  function redraw() {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = thickness;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i < pointsRef.current.length; i++) {
      const p = pointsRef.current[i];
      const prev = pointsRef.current[i - 1];
      if (!prev) {
        ctx.moveTo(p.x, p.y);
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.stroke();
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (remaining <= 0) return;
    const c = canvasRef.current!;
    c.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    addPoint(e);
  }
  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    addPoint(e);
  }
  function handlePointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    addPoint(e);
  }

  function addPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const t = ((performance.now() - (startTimeRef.current || 0)) / 1000) | 0;
    pointsRef.current.push({ x, y, t });
    redraw();
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", touchAction: "none" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      />
      <div
        style={{
          position: "absolute",
          top: 8,
          right: 8,
          padding: "4px 8px",
          borderRadius: 8,
          background: "rgba(0,0,0,0.5)",
          fontWeight: 600,
        }}
      >
        {Math.ceil(remaining)}s
      </div>
    </div>
  );
}


