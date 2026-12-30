"use client";

import React from "react";

interface WitaneKnobProps {
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  size?: number;
  label?: string;
  valueLabel?: string;
  accent?: string;
  onChange: (next: number) => void;
}

export function WitaneKnob({
  value,
  min,
  max,
  defaultValue,
  size = 34,
  label,
  valueLabel,
  accent = "var(--wl-accent)",
  onChange,
}: WitaneKnobProps) {
  const norm = Math.max(0, Math.min(1, (value - min) / Math.max(0.0001, max - min)));
  const angleDeg = -135 + norm * 270;
  const r = size / 2 - 3;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const arcLen = circumference * 0.75;
  const dashOffset = arcLen * (1 - norm);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startVal = value;
    const span = max - min;
    const onMove = (me: MouseEvent) => {
      const dy = startY - me.clientY;
      const next = Math.max(min, Math.min(max, startVal + (dy / 110) * span));
      onChange(next);
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div className="inline-flex flex-col items-center gap-0.5 select-none">
      {label && <span className="text-[10px] font-medium text-[var(--wl-text-muted)] leading-none">{label}</span>}
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onChange(defaultValue ?? (min + max) / 2);
        }}
        title={`${label ?? "Knob"}: ${valueLabel ?? value.toFixed(1)} (Drag up/down · Double-click to reset)`}
        style={{ width: size, height: size }}
        className="relative cursor-ns-resize flex items-center justify-center"
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
          {/* Background 270° track */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--wl-border)"
            strokeWidth={2.5}
            strokeDasharray={`${arcLen} ${circumference}`}
            transform={`rotate(135 ${cx} ${cy})`}
            strokeLinecap="round"
            opacity={0.55}
          />
          {/* Active cyan value arc */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={accent}
            strokeWidth={2.5}
            strokeDasharray={`${arcLen} ${circumference}`}
            strokeDashoffset={dashOffset}
            transform={`rotate(135 ${cx} ${cy})`}
            strokeLinecap="round"
          />
          {/* White hardware cap */}
          <circle
            cx={cx}
            cy={cy}
            r={Math.max(6, r - 4)}
            fill="#EEF4FF"
            stroke="#061945"
            strokeWidth={1.5}
          />
          {/* Indicator needle */}
          <line
            x1={cx}
            y1={cy}
            x2={cx}
            y2={cy - Math.max(4, r - 6)}
            stroke="#041232"
            strokeWidth={2}
            strokeLinecap="round"
            transform={`rotate(${angleDeg} ${cx} ${cy})`}
          />
        </svg>
      </div>
      {valueLabel && (
        <span className="font-mono text-[9px] text-[var(--wl-text-dim)] leading-none">{valueLabel}</span>
      )}
    </div>
  );
}
