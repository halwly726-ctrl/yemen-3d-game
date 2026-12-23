import { ar, CURRENCY, DISHES, getLevel, num, type DishId } from "../game/data";
import type { HudState } from "../game/Game";
import { banknoteUrl } from "../game/textures";
import { cn } from "../utils/cn";
import { Coin, Heart, PauseIcon, SoundIcon } from "./Icons";

interface Props {
  hud: HudState;
  thumbs: Record<DishId, string>;
  touch: boolean;
  onPause: () => void;
  onMute: () => void;
  onDrop: (i: number) => void;
}

const panel = "rounded-2xl border border-[#d8b77c] bg-[#fdf6e6]/95 shadow-[0_6px_18px_rgba(40,18,6,0.35)]";

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.currentTarget.blur();
        onClick();
      }}
      className={cn(panel, "pointer-events-auto grid h-11 w-11 place-items-center text-[#5a2d14] active:scale-90")}
    >
      {children}
    </button>
  );
}

export default function Hud({ hud, thumbs, touch, onPause, onMute, onDrop }: Props) {
  const level = getLevel(hud.level);
  const progress = Math.min(1, hud.served / hud.quota);

  return (
    <>
      {hud.hearts < 3 && <div key={hud.hearts} className="damage-flash pointer-events-none absolute inset-0 z-10" />}

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:p-3">
        <div className={cn(panel, "min-w-32 px-3 py-1.5 short:py-1")}>
          <div className="flex items-baseline gap-1.5 text-[#4a2410]">
            <span className="font-display text-lg leading-tight font-bold">{level.city}</span>
            <span className="text-[11px] font-bold text-[#9a6a3a]">مستوى {ar(hud.level)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <div className="flex" aria-label={`القلوب ${hud.hearts}`}>
              {[0, 1, 2].map((i) => (
                <Heart key={i} filled={i < hud.hearts} className="h-4 w-4 sm:h-5 sm:w-5" />
              ))}
            </div>
            <span className="text-xs font-extrabold text-[#6b3a1c]">
              {ar(hud.served)}/{ar(hud.quota)}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#e7d5b0]">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#1f8a5b] to-[#63bd6a] transition-[width] duration-500"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div className={cn(panel, "flex items-center gap-1.5 px-2 py-1 sm:gap-2 sm:px-3")}>
            <img src={banknoteUrl(1000)} alt="" className="hidden h-6 w-[51px] rounded-sm shadow sm:block" />
            <Coin className="sm:hidden" />
            <span key={hud.score} className="score-pop min-w-10 text-center text-lg font-black text-[#4a2410] sm:text-2xl">
              {num(hud.score)}
            </span>
            <span className="-ms-1 text-[11px] font-extrabold text-[#9a6a3a]">{CURRENCY}</span>
          </div>
          {hud.combo > 1 && (
            <span
              key={hud.combo}
              className="score-pop rounded-full bg-gradient-to-l from-[#c8381f] to-[#e9822b] px-2.5 py-0.5 text-xs font-extrabold text-white shadow-md"
            >
              سلسلة ×{ar(hud.combo)}
            </span>
          )}
        </div>

        <div className="flex gap-1.5">
          <IconButton label={hud.muted ? "تشغيل الصوت" : "كتم الصوت"} onClick={onMute}>
            <SoundIcon muted={hud.muted} className="h-5 w-5" />
          </IconButton>
          <IconButton label="إيقاف مؤقت" onClick={onPause}>
            <PauseIcon className="h-5 w-5" />
          </IconButton>
        </div>
      </div>

      {/* toast */}
      {hud.toast && (
        <div className="pointer-events-none absolute inset-x-0 top-[104px] z-20 flex justify-center px-4 short:top-[60px]">
          <div
            key={hud.toastId}
            role="status"
            className="toast rounded-full bg-[#3a1b0c]/92 px-4 py-1.5 text-center text-sm font-bold text-[#ffe9bd] shadow-lg"
          >
            {hud.toast}
          </div>
        </div>
      )}

      {/* tray */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        {hud.prompt && (
          <div className="flex max-w-[92%] items-center gap-1.5 rounded-full bg-[#fdf6e6]/95 px-3 py-1 text-xs font-extrabold text-[#4a2410] shadow-md sm:text-sm">
            {!touch && <kbd className="rounded border border-[#b98f55] bg-white px-1.5 font-sans text-[11px]">مسافة</kbd>}
            <span className="truncate">{hud.prompt}</span>
          </div>
        )}
        <div className={cn(panel, "pointer-events-auto flex items-center gap-1.5 p-1.5 sm:gap-2")}>
          <span className="hidden px-1 text-xs font-extrabold text-[#8a5a2e] sm:block">الصينية</span>
          {Array.from({ length: hud.capacity }, (_, i) => {
            const dish = hud.tray[i];
            return (
              <button
                key={i}
                type="button"
                disabled={!dish}
                aria-label={dish ? `أرجع ${DISHES[dish].name}` : "مكان فارغ"}
                title={dish ? `أرجع ${DISHES[dish].name}` : undefined}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDrop(i);
                }}
                className={cn(
                  "relative grid h-10 w-10 place-items-center rounded-xl border-2 sm:h-14 sm:w-14 short:h-10 short:w-10",
                  dish
                    ? "border-[#c9973f] bg-gradient-to-b from-white to-[#f6e4bd] active:scale-90"
                    : "border-dashed border-[#d3b98a] bg-[#f4e8cd]/60",
                )}
              >
                {dish && <img src={thumbs[dish]} alt={DISHES[dish].name} className="score-pop h-full w-full" />}
                {dish && (
                  <span className="absolute -top-1.5 -left-1.5 grid h-4 w-4 place-items-center rounded-full bg-[#8e2a1a] text-[10px] leading-none font-bold text-white">
                    ×
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!touch && (
        <p className="pointer-events-none absolute bottom-3 left-3 z-20 hidden rounded-2xl bg-black/45 px-3 py-1.5 text-[11px] leading-relaxed font-bold text-[#ffeccb] lg:block short:hidden">
          الأسهم أو WASD للحركة · مسافة للأخذ
          <br />
          Q للإرجاع · P للإيقاف · أو انقر على المكان
        </p>
      )}
    </>
  );
}
