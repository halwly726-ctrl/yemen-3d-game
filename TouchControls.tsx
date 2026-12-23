import { useRef, useState } from "react";
import { cn } from "../utils/cn";
import { TrayIcon } from "./Icons";

interface Props {
  onStick: (x: number, z: number) => void;
  onAction: () => void;
  ready: boolean;
}

const RADIUS = 42;

export default function TouchControls({ onStick, onAction, ready }: Props) {
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [pressed, setPressed] = useState(false);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    let x = e.clientX - (rect.left + rect.width / 2);
    let y = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(x, y);
    if (len > RADIUS) {
      x = (x / len) * RADIUS;
      y = (y / len) * RADIUS;
    }
    setKnob({ x, y });
    onStick(x / RADIUS, y / RADIUS);
  };

  const release = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    onStick(0, 0);
  };

  return (
    <>
      <div
        role="application"
        aria-label="عصا التحكم"
        className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 z-30 grid h-28 w-28 touch-none place-items-center rounded-full border-2 border-[#f2d59a]/80 bg-[#3a1d0e]/45 shadow-lg"
        onPointerDown={(e) => {
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <span className="pointer-events-none absolute top-1 text-[10px] text-[#ffe6b3]">▲</span>
        <span className="pointer-events-none absolute bottom-1 text-[10px] text-[#ffe6b3]">▼</span>
        <span className="pointer-events-none absolute left-2 text-[10px] text-[#ffe6b3]">◀</span>
        <span className="pointer-events-none absolute right-2 text-[10px] text-[#ffe6b3]">▶</span>
        <div
          className="pointer-events-none h-12 w-12 rounded-full border-2 border-[#8a5a20] bg-gradient-to-br from-[#ffe7a8] to-[#d59a32] shadow-md"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      <button
        type="button"
        aria-label="خذ أو قدّم"
        onPointerDown={(e) => {
          e.preventDefault();
          setPressed(true);
          onAction();
        }}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        className={cn(
          "absolute right-3 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 grid h-20 w-20 touch-none place-items-center rounded-full border-4 shadow-xl transition-transform",
          ready
            ? "action-ready border-[#ffe6a6] bg-gradient-to-br from-[#e2552f] to-[#a4231b] text-white"
            : "border-[#f2d59a]/70 bg-[#3a1d0e]/55 text-[#ffe6b3]",
          pressed && "scale-90",
        )}
      >
        <TrayIcon className="h-9 w-9" />
      </button>
    </>
  );
}
