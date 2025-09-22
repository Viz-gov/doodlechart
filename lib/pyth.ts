export const PYTH_BONK_USD_FEED_ID = process.env.NEXT_PUBLIC_PYTH_BONK_USD_FEED_ID || "";

export function pythPriceToFloat(price: string | number, expo: number): number {
  const p = typeof price === "string" ? parseFloat(price) : price;
  return p * Math.pow(10, expo);
}


