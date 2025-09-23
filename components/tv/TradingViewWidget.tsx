"use client";
import { memo, useEffect, useRef } from "react";

function TradingViewWidget({ symbol = "CRYPTO:BTCUSD", interval = "D" }: { symbol?: string; interval?: string }) {
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!container.current) return;

    // Clear any previous embed
    container.current.innerHTML = `
      <div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div>
    `;

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = `{
      "allow_symbol_change": true,
      "calendar": false,
      "details": false,
      "hide_side_toolbar": true,
      "hide_top_toolbar": false,
      "hide_legend": false,
      "hide_volume": true,
      "hotlist": false,
      "interval": "${interval}",
      "locale": "en",
      "save_image": true,
      "style": "2",
      "symbol": "${symbol}",
      "theme": "dark",
      "timezone": "Etc/UTC",
      "backgroundColor": "#0F0F0F",
      "gridColor": "rgba(242, 242, 242, 0.06)",
      "overrides": {
        "mainSeriesProperties.style": 2
      },
      "watchlist": [],
      "withdateranges": false,
      "compareSymbols": [],
      "studies": [],
      "autosize": true
    }`;
    container.current.appendChild(script);

    return () => {
      try {
        if (container.current) {
          container.current.innerHTML = "";
        }
      } catch {}
    };
  }, [symbol, interval]);

  return (
    <div
      className="tradingview-widget-container"
      ref={container}
      style={{ height: "100%", width: "100%" }}
    >
      <div className="tradingview-widget-container__widget" style={{ height: "100%", width: "100%" }} />
    </div>
  );
}

export default memo(TradingViewWidget);


