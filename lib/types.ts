export type SupportedToken = "BTC";

export type Timeframe = "1m" | "5m" | "10m";

export interface PricePoint {
  time: number; // unix ms
  price: number; // in USD
}

export interface SeriesPoint {
  time: number; // unix ms or relative seconds depending on context
  value: number; // normalized 0..1 or absolute price depending on context
}

export interface DrawPoint {
  x: number; // px
  y: number; // px
  t: number; // seconds from draw start
}

export interface DrawPathExport {
  durationSeconds: number;
  width: number;
  height: number;
  points: DrawPoint[];
}

export interface GameResult {
  score: number; // 0..100
  pointsAwarded: number;
}

export const TOKEN_TO_COINGECKO_ID: Record<SupportedToken, string> = {
  BTC: "bitcoin",
};

export const TOKEN_TO_BINANCE_SYMBOL: Record<SupportedToken, string> = {
  BTC: "BTCUSDT",
};

export const TIMEFRAME_MINUTES: Record<Timeframe, number> = {
  "1m": 1,
  "5m": 5,
  "10m": 10,
};


