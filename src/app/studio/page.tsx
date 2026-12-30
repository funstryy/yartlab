import React, { Suspense } from "react";
import type { Metadata } from "next";
import { WitaneStudioDaw } from "@/components/yart/witane-studio-daw";

export const metadata: Metadata = {
  title: "Studio DAW",
  description: "YartLab Cashout Studio 3.0 — Multitrack Web Audio DAW with In Tune, Drum Machine, Sampler, FX, Mixer, Mastering & BandLab import.",
};

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#020B1F] text-xs font-semibold text-[#A9BDEB]">
          Loading YartLab Studio…
        </div>
      }
    >
      <WitaneStudioDaw />
    </Suspense>
  );
}
