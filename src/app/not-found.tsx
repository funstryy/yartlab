import { DAW_NAME } from "@/config/brand";
import Link from "next/link";
import { Sliders, FolderOpen } from "lucide-react";

export default function NotFound() {
  return (
    <div className="bg-white text-[#222529] py-28 px-5">
      <div className="mx-auto max-w-lg text-center space-y-6">
        <div className="font-mono text-sm font-semibold uppercase tracking-widest text-[#3b5bff]">
          {DAW_NAME}
        </div>
        <h1 className="text-4xl font-medium tracking-[-0.025em]">Page not found</h1>
        <p className="text-sm text-[#5d646e]">
          Open the studio or choose a saved project from your library.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/studio"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#222529] px-6 text-sm font-medium text-white hover:bg-[#3a3f46]"
          >
            <Sliders className="h-4 w-4" /> Open Studio
          </Link>
          <Link
            href="/library"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#d5dce3] px-5 text-sm font-medium text-[#222529] hover:bg-[#f0f3f5]"
          >
            <FolderOpen className="h-4 w-4" /> Library
          </Link>
        </div>
      </div>
    </div>
  );
}
