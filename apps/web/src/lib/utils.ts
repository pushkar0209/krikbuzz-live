import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const TEAM_PALETTES = [
  { bg: "bg-emerald-500/15", text: "text-emerald-400", border: "border-emerald-500/30" },
  { bg: "bg-sky-500/15", text: "text-sky-400", border: "border-sky-500/30" },
  { bg: "bg-amber-500/15", text: "text-amber-400", border: "border-amber-500/30" },
  { bg: "bg-violet-500/15", text: "text-violet-400", border: "border-violet-500/30" },
  { bg: "bg-rose-500/15", text: "text-rose-400", border: "border-rose-500/30" },
  { bg: "bg-cyan-500/15", text: "text-cyan-400", border: "border-cyan-500/30" },
];

export function getTeamPalette(shortName: string) {
  let hash = 0;
  for (let i = 0; i < shortName.length; i++) {
    hash = (hash * 31 + shortName.charCodeAt(i)) >>> 0;
  }
  return TEAM_PALETTES[hash % TEAM_PALETTES.length];
}
