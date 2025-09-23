"use client";
import { useEffect, useRef } from "react";
import type { IChartApi, ISeriesApi, UTCTimestamp } from "lightweight-charts";
import { createChart } from "lightweight-charts";

export default function BlankFutureChart({ minutesAhead = 10, height = 320 }: { minutesAhead?: number; height?: number }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!chartRef.current) {
      const chart = createChart(container, {
        height,
        layout: { background: { color: "transparent" }, textColor: "#cbd5e1" },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false },
        grid: { horzLines: { color: "#1f2937" }, vertLines: { color: "#1f2937" } },
      });
      chartRef.current = chart;
      const anyChart = chart as unknown as {
        addAreaSeries?: (opts: { lineColor: string; topColor: string; bottomColor: string }) => ISeriesApi<'Area'>;
        addSeries?: (opts: { type: 'Area'; lineColor: string; topColor: string; bottomColor: string }) => ISeriesApi<'Area'>;
      };
      if (typeof anyChart.addAreaSeries === "function") {
        seriesRef.current = anyChart.addAreaSeries({
          lineColor: "#64748b",
          topColor: "rgba(100,116,139,0.10)",
          bottomColor: "rgba(100,116,139,0.0)",
        });
      } else if (typeof anyChart.addSeries === "function") {
        seriesRef.current = anyChart.addSeries({
          type: "Area",
          lineColor: "#64748b",
          topColor: "rgba(100,116,139,0.10)",
          bottomColor: "rgba(100,116,139,0.0)",
        });
      }
    }

    // visible range: now -> now + minutesAhead
    const nowSec = Math.floor(Date.now() / 1000) as UTCTimestamp;
    const futureSec = (nowSec + minutesAhead * 60) as UTCTimestamp;
    chartRef.current!.timeScale().setVisibleRange({ from: nowSec, to: futureSec });
  }, [minutesAhead, height]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
        seriesRef.current = null;
      }
    };
  }, []);

  return <div ref={containerRef} style={{ width: "100%", height }} />;
}


