"use client";
import { useEffect, useRef } from "react";
import type { ISeriesApi, UTCTimestamp } from "lightweight-charts";
import { createChart } from "lightweight-charts";
import { PricePoint } from "@/lib/types";

export default function PriceChart({
  data,
  height = 320,
}: {
  data: PricePoint[];
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    if (!chartRef.current) {
      chartRef.current = createChart(containerRef.current, {
        height,
        layout: { textColor: "#cbd5e1", background: { color: "transparent" } },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false },
        grid: { horzLines: { color: "#1f2937" }, vertLines: { color: "#1f2937" } },
      });
      seriesRef.current = chartRef.current.addAreaSeries({
        lineColor: "#34d399",
        topColor: "rgba(52, 211, 153, 0.25)",
        bottomColor: "rgba(52, 211, 153, 0.0)",
      });
    }
    const s = seriesRef.current!;
    s.setData(
      data.map((p) => ({
        time: (Math.floor(p.time / 1000) as UTCTimestamp),
        value: p.price,
      }))
    );
    chartRef.current!.timeScale().fitContent();
  }, [data, height]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null as any;
        seriesRef.current = null;
      }
    };
  }, []);

  return <div ref={containerRef} style={{ width: "100%", height }} />;
}


