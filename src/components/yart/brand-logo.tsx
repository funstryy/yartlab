/* eslint-disable @next/next/no-img-element */
import React from "react";
import { DAW_LOGO, DAW_NAME } from "@/config/brand";

interface BrandLogoProps {
  inverted?: boolean;
  compact?: boolean;
  suffix?: string;
}

export function BrandLogo({ inverted = false, compact = false, suffix }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <img src={DAW_LOGO} alt={compact ? DAW_NAME : ""} width={32} height={32} className="shrink-0 h-8 w-8 object-contain" />
      {!compact && (
        <span className="text-[19px] font-bold tracking-[-0.03em]">
          <span className={inverted ? "text-white" : "text-[#16121f]"}>{DAW_NAME}</span>
          {suffix && (
            <span className={`ml-1.5 font-normal ${inverted ? "text-white/75" : "text-[#5d646e]"}`}>{suffix}</span>
          )}
        </span>
      )}
    </span>
  );
}
