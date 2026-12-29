import React from "react";
import Link from "next/link";
import { Sliders, Users, FolderOpen, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="bg-white text-[#222529] py-28 px-5">
      <div className="mx-auto max-w-lg text-center space-y-6">
        <div className="font-mono text-sm font-semibold uppercase tracking-widest text-[#3b5bff]">
          YartStudio
        </div>
        <h1 className="text-4xl font-medium tracking-[-0.025em]">Page not found</h1>
        <p className="text-sm text-[#5d646e]">
          That link doesn’t exist in YartStudio. Jump straight into the Studio, Collab rooms, or your Library below.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/studio"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#222529] px-6 text-sm font-medium text-white hover:bg-[#3a3f46]"
          >
            <Sliders className="h-4 w-4" /> Open Studio
          </Link>
          <Link
            href="/collab"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#d5dce3] px-5 text-sm font-medium text-[#222529] hover:bg-[#f0f3f5]"
          >
            <Users className="h-4 w-4" /> Collab Rooms
          </Link>
          <Link
            href="/library"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#d5dce3] px-5 text-sm font-medium text-[#222529] hover:bg-[#f0f3f5]"
          >
            <FolderOpen className="h-4 w-4" /> Library
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-[#5d646e] hover:text-[#222529]"
          >
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </div>
    </div>
  );
}
