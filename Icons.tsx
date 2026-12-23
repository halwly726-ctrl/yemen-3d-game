import type { SVGProps } from "react";
import { banknoteUrl } from "../game/textures";
import { cn } from "../utils/cn";

type P = SVGProps<SVGSVGElement>;

const base = (props: P) => ({ viewBox: "0 0 24 24", fill: "currentColor", "aria-hidden": true, ...props });

export const PauseIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="6" y="5" width="4" height="14" rx="1.5" />
    <rect x="14" y="5" width="4" height="14" rx="1.5" />
  </svg>
);

export const PlayIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
  </svg>
);

export const SoundIcon = ({ muted, ...p }: P & { muted: boolean }) => (
  <svg {...base(p)}>
    <path d="M4 9h3l5-4v14l-5-4H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Z" />
    {muted ? (
      <path d="m15.5 9 6 6m0-6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    ) : (
      <path
        d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    )}
  </svg>
);

export const Heart = ({ filled, className }: { filled: boolean; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={cn("h-5 w-5", className)}>
    <path
      d="M12 20.5S3.5 15.4 3.5 9.2A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8.5 1.9c0 6.2-8.5 11.3-8.5 11.3Z"
      fill={filled ? "#d6322b" : "transparent"}
      stroke={filled ? "#8e1a15" : "#b89a7a"}
      strokeWidth="1.8"
    />
  </svg>
);

export const Star = ({ filled, className }: { filled: boolean; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={className}>
    <path
      d="m12 2.8 2.8 5.8 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.5l6.3-.9L12 2.8Z"
      fill={filled ? "#f2b134" : "#e6d8bd"}
      stroke={filled ? "#a86b10" : "#bfa982"}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

export const TrayIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5a1.4 1.4 0 0 1 1.4 1.4v.2C17.6 7.2 20.6 10.6 21 15H3c.4-4.400 3.400-7.800 7.600-8.400v-.2A1.4 1.4 0 0 1 12 5Z" />
    <rect x="2" y="16.5" width="20" height="2.600" rx="1.300" />
  </svg>
);

export function Coin({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-[#a86b10] bg-gradient-to-br from-[#ffe28a] to-[#e2a21f] text-[10px] font-black leading-none text-[#6b4306]",
        className,
      )}
    >
      ر.ي
    </span>
  );
}

/** Yemeni qamariya (stained glass half-moon) used as a card crest. */
export function Qamariya({ className }: { className?: string }) {
  const colors = ["#d7263d", "#f4a300", "#1b998b", "#2e5eaa", "#1b998b", "#f4a300", "#d7263d"];
  const sector = (r0: number, r1: number, a0: number, a1: number) => {
    const pt = (r: number, a: number) => `${100 + Math.cos(a) * r} ${100 + Math.sin(a) * r}`;
    return `M${pt(r1, a0)} A${r1} ${r1} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 0 0 ${pt(r0, a0)}Z`;
  };
  const span = (i: number, n: number, gap: number): [number, number] => [
    Math.PI + (i * Math.PI) / n + gap,
    Math.PI + ((i + 1) * Math.PI) / n - gap,
  ];
  return (
    <svg viewBox="0 0 200 108" className={className} aria-hidden>
      <path d="M2 100a98 98 0 0 1 196 0v8H2Z" fill="#fffaf0" stroke="#c9973f" strokeWidth="3" />
      {colors.map((c, i) => (
        <path key={i} d={sector(56, 89, ...span(i, 7, 0.035))} fill={c} />
      ))}
      {colors.slice(0, 5).map((_, i) => (
        <path key={i} d={sector(24, 49, ...span(i, 5, 0.06))} fill={["#2e5eaa", "#f4d35e", "#d7263d"][i % 3]} />
      ))}
      <path d="M82 100a18 18 0 0 1 36 0Z" fill="#f4d35e" />
      {colors.map((_, i) => {
        const a = Math.PI + ((i + 0.5) * Math.PI) / 7;
        return (
          <circle
            key={i}
            cx={100 + Math.cos(a) * 73}
            cy={100 + Math.sin(a) * 73}
            r="6"
            fill={colors[(i + 3) % 7]}
            stroke="#fffaf0"
            strokeWidth="3.500"
          />
        );
      })}
    </svg>
  );
}

/** A hand of Yemeni rial notes. */
export function NoteFan({ notes, className }: { notes: number[]; className?: string }) {
  return (
    <div className={cn("flex justify-center", className)} dir="ltr" aria-hidden>
      {notes.map((n, i) => {
        const k = i - (notes.length - 1) / 2;
        return (
          <img
            key={i}
            src={banknoteUrl(n)}
            alt=""
            className="-mx-3 h-10 w-[85px] rounded-sm shadow-md short:h-7 short:w-[60px]"
            style={{ transform: `translateY(${Math.abs(k) * 4}px) rotate(${k * 7}deg)` }}
          />
        );
      })}
    </div>
  );
}
