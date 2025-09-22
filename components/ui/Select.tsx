"use client";
import { ChangeEvent } from "react";

interface Option<T extends string> {
  label: string;
  value: T;
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (val: T) => void;
  options: Option<T>[];
  ariaLabel?: string;
}) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value as T)}
      style={{
        padding: "8px 12px",
        borderRadius: 8,
        border: "1px solid rgba(255,255,255,0.15)",
        background: "transparent",
        color: "inherit",
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} style={{ color: "black" }}>
          {o.label}
        </option>
      ))}
    </select>
  );
}


