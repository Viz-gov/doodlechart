export interface DrawingPricePoint {
  t: number;     // timestamp (relative to drawing start)
  price: number; // normalized price (0-1 range, then scaled)
  volume?: number; // optional volume based on drawing pressure/speed
}

export interface SavedDrawingItem {
  id: string;
  timestamp: number;
  dataUrl: string; // PNG data URL
  width: number;
  height: number;
  token?: string;
  timeframe?: string;
  points?: { x: number; y: number; t: number }[];
  drawingPriceData?: DrawingPricePoint[]; // Add this
  accuracy?: number;
  direction?: string; // e.g., "up vs down"
}

export function getSavedDrawings(storageKey: string): SavedDrawingItem[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const arr = JSON.parse(raw) as SavedDrawingItem[];
    if (!Array.isArray(arr)) return [];
    return arr;
  } catch {
    return [];
  }
}

export function addSavedDrawing(storageKey: string, item: SavedDrawingItem): SavedDrawingItem[] {
  const prev = getSavedDrawings(storageKey);
  const next = [...prev, item];
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {}
  return next;
}

export function updateSavedDrawing(
  storageKey: string,
  id: string,
  partial: Partial<SavedDrawingItem>
): SavedDrawingItem[] {
  const prev = getSavedDrawings(storageKey);
  const idx = prev.findIndex((it) => it.id === id);
  if (idx === -1) return prev;
  const updated = { ...prev[idx], ...partial } as SavedDrawingItem;
  const next = [...prev];
  next[idx] = updated;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {}
  return next;
}


