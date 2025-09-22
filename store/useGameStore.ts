"use client";
import { create } from "zustand";
import { SupportedToken, Timeframe } from "@/lib/types";

interface GameState {
  token: SupportedToken;
  timeframe: Timeframe;
  penThickness: number;
  setToken: (t: SupportedToken) => void;
  setTimeframe: (t: Timeframe) => void;
  setPenThickness: (n: number) => void;
}

export const useGameStore = create<GameState>((set) => ({
  token: "BTC",
  timeframe: "1m",
  penThickness: 6,
  setToken: (t) => set({ token: t }),
  setTimeframe: (t) => set({ timeframe: t }),
  setPenThickness: (n) => set({ penThickness: Math.max(2, Math.min(24, Math.round(n))) }),
}));


