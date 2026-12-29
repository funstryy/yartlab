import React from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/yart/brand-logo";

const FOOTER_GROUPS = [
  {
    heading: "Features",
    links: [
      { label: "Studio DAW", href: "/studio" },
      { label: "Plugins, VSTs & BandLab Transfer", href: "/plugins" },
      { label: "Collab & Bands", href: "/collab" },
      { label: "Sounds & Loops", href: "/sounds" },
      { label: "Mastering", href: "/mastering" },
      { label: "Stem Splitter", href: "/splitter" },
    ],
  },
  {
    heading: "Release & Share",
    links: [
      { label: "For You Feed", href: "/feed" },
      { label: "My Library & Projects", href: "/library" },
      { label: "Distribution (Free)", href: "/distribution" },
      { label: "Explore & Charts", href: "/explore" },
    ],
  },
  {
    heading: "Platform",
    links: [
      { label: "Desktop & Mobile Apps", href: "/download" },
      { label: "Audio Engine Check", href: "/download#capabilities" },
      { label: "Stress-Test Lab", href: "/stress-test" },
      { label: "100% Free Pledge", href: "/#free-forever" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-[#e5e9ee] bg-white text-[#222529]">
      <div className="mx-auto max-w-[1312px] px-5 py-16 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-5">
            <Link href="/" className="inline-block">
              <BrandLogo />
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-[#5d646e]">
              Every music creation tool — multitrack DAW, sounds, mastering, stem splitter, and distribution — 100% free forever with zero memberships.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/studio"
                className="inline-flex h-10 items-center rounded-full bg-[#222529] px-5 text-sm font-medium text-white hover:bg-[#3a3f46]"
              >
                Open Web Studio
              </Link>
              <Link
                href="/download"
                className="inline-flex h-10 items-center rounded-full border border-[#d5dce3] px-5 text-sm font-medium text-[#222529] hover:bg-[#f0f3f5]"
              >
                Get Apps
              </Link>
            </div>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <div key={group.heading}>
              <h3 className="text-sm font-semibold text-[#222529]">{group.heading}</h3>
              <ul className="mt-4 space-y-3">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-[#5d646e] transition-colors hover:text-[#222529]"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-[#e5e9ee] pt-8 text-xs text-[#5d646e] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} YartStudio. Built for independent musicians — always free, no corporate paywalls.</p>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/studio" className="hover:text-[#222529]">
              Studio
            </Link>
            <Link href="/splitter" className="hover:text-[#222529]">
              Splitter
            </Link>
            <Link href="/stress-test" className="hover:text-[#222529]">
              Stress Lab
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
