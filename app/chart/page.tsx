"use client";
import TradingViewWidget from "@/components/tv/TradingViewWidget";

export default function ChartPage() {
  return (
    <main style={{ height: "100vh", width: "100%", padding: 0 }}>
      <div style={{ height: "100%", width: "100%" }}>
        <TradingViewWidget symbol="CRYPTO:BTCUSD" interval="1" />
      </div>
    </main>
  );
}


