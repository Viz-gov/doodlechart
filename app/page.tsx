"use client";
import Link from "next/link";
import { Wallet } from "@coinbase/onchainkit/wallet";
import { useAccount } from "wagmi";
import { useEffect, useMemo, useState } from "react";

export default function Home() {
  const { address } = useAccount();
  const storageKey = useMemo(
    () => (address ? `dc_points_${address}` : `dc_points_guest`),
    [address]
  );
  const [points, setPoints] = useState<number>(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setPoints(raw ? parseInt(raw) || 0 : 0);
    } catch {}
  }, [storageKey]);

  return (
    <main
      style={{
        display: "flex",
        minHeight: "100vh",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        padding: 24,
        textAlign: "center",
      }}
    >
      <header
        style={{
          position: "absolute",
          top: 16,
          right: 16,
        }}
      >
        <Wallet />
      </header>

      <h1 style={{ fontSize: 36, fontWeight: 700 }}>Doodle Chart</h1>
      <p style={{ maxWidth: 720, lineHeight: 1.6, opacity: 0.9 }}>
        Draw your prediction of where a token will move next. Connect your
        wallet to track wins and accumulate points. Press Start Game to pick a
        token and timeframe, draw your projection, and get scored when the
        market catches up.
      </p>

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span style={{ opacity: 0.75 }}>Your points:</span>
        <strong style={{ fontSize: 18 }}>{points}</strong>
      </div>

      <Link
        href="/game"
        style={{
          display: "inline-block",
          padding: "12px 20px",
          background: "#2563eb",
          color: "white",
          borderRadius: 10,
          fontWeight: 600,
        }}
      >
        Start Game
      </Link>
    </main>
  );
}
