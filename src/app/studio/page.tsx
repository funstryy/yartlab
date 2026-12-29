import type { Metadata } from "next";
import { StudioDaw } from "@/components/yart/studio-daw";

export const metadata: Metadata = {
  title: "Web Studio DAW",
  description: "Multitrack Web Audio step sequencer, synthesizer, and 64-track DAW stress tester.",
};

export default function StudioPage() {
  return <StudioDaw />;
}
