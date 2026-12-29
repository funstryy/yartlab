"use client";

import React, { useRef } from "react";

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}

/** BandLab-style white rotary knob with purple progress arc: drag vertically, scroll, or use arrow keys. */
export function Knob({ label, value, min, max, step = 1, unit = "", onChange }: KnobProps) {
  const drag = useRef<{ y: number; v: number } | null>(null);
  const range = max - min || 1;
  const frac = Math.min(1, Math.max(0, (value - min) / range));
  const angle = -135 + frac * 270;
  const snap = (v: number) => {
    const s = Math.round((v - min) / step) * step + min;
    return Math.min(max, Math.max(min, Number(s.toFixed(4))));
  };
  const rad = (a: number) => ((a - 90) * Math.PI) / 180;
  const arc = (a0: number, a1: number) => {
    const r = 18;
    const x0 = 22 + r * Math.cos(rad(a0));
    const y0 = 22 + r * Math.sin(rad(a0));
    const x1 = 22 + r * Math.cos(rad(a1));
    const y1 = 22 + r * Math.sin(rad(a1));
    return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
  };
  return (
    <div className="flex w-[60px] flex-col items-center select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        title={`${label}: ${Number.isInteger(value) ? value : value.toFixed(2)}${unit} (drag up/down, double-click to reset)`}
        className="relative h-[44px] w-[44px] cursor-ns-resize touch-none outline-none focus-visible:ring-2 focus-visible:ring-[#a855f7] rounded-full"
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, v: value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const dv = ((drag.current.y - e.clientY) / 140) * range;
          onChange(snap(drag.current.v + dv));
        }}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => onChange(snap((min + max) / 2))}
        onWheel={(e) => onChange(snap(value + (e.deltaY < 0 ? step : -step)))}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") onChange(snap(value + step));
          if (e.key === "ArrowDown" || e.key === "ArrowLeft") onChange(snap(value - step));
        }}
      >
        <svg viewBox="0 0 44 44" className="h-full w-full">
          <path d={arc(-135, 135)} stroke="#2d2247" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          {frac > 0.01 && (
            <path d={arc(-135, angle)} stroke="#a855f7" strokeWidth="3" fill="none" strokeLinecap="round" />
          )}
          <circle cx="22" cy="22" r="12.5" fill="#f8fafc" stroke="#181226" strokeWidth="1.5" />
          <line
            x1="22"
            y1="22"
            x2={22 + 9.5 * Math.cos(rad(angle))}
            y2={22 + 9.5 * Math.sin(rad(angle))}
            stroke="#140c24"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="mt-0.5 max-w-full truncate text-[10px] font-medium text-[#b5a7d6]">{label}</span>
      <span className="font-mono text-[9px] text-[#e9d5ff]/80">
        {Number.isInteger(value) ? value : value.toFixed(1)}
        {unit}
      </span>
    </div>
  );
}
