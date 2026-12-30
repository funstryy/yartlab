import React, { Suspense } from "react";
import type { Metadata } from "next";
import { DAW_NAME } from "@/config/brand";
import { WitaneStudioDaw } from "@/components/yart/witane-studio-daw";

export const metadata: Metadata = {
  title: "Studio DAW",
  description: `${DAW_NAME} is a multitrack browser studio with recording, sequencing, effects, mixing, and mastering.`,
};

export default function StudioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#020B1F] text-xs font-semibold text-[#A9BDEB]">
          Loading {DAW_NAME} Studio…
        </div>
      }
    >
      <WitaneStudioDaw />
    </Suspense>
  );
}
