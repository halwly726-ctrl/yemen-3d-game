import { useEffect, useRef, type ReactNode } from "react";
import { ar, DISHES, getLevel, money, num, toNotes, type DishId } from "../game/data";
import type { HudState, SaveData } from "../game/Game";
import { cn } from "../utils/cn";
import { Coin, NoteFan, PlayIcon, Qamariya, Star } from "./Icons";

type Thumbs = Record<DishId, string>;

/** Focuses the main button after a short delay so a held Space key can't skip screens. */
function useDelayedFocus() {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => ref.current?.focus({ preventScroll: true }), 550);
    return () => clearTimeout(id);
  }, []);
  return ref;
}

function Card({ children, className, crest = true }: { children: ReactNode; className?: string; crest?: boolean }) {
  return (
    <div
      className={cn(
        "card-in pointer-events-auto relative flex max-h-full w-full max-w-md flex-col rounded-[28px] border-2 border-[#d9a94e] bg-[#fdf5e3] text-center text-[#43210f] shadow-[0_24px_60px_rgba(25,8,0,0.55)]",
        className,
      )}
    >
      {crest && <Qamariya className="mx-auto -mt-px w-36 shrink-0 translate-y-2 short:hidden" />}
      <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-3 pb-5 short:py-3">{children}</div>
    </div>
  );
}

const primary =
  "flex w-full items-center justify-center gap-2 rounded-2xl border-b-4 border-[#6e1710] bg-gradient-to-b from-[#d9482c] to-[#a9271c] px-5 py-3 text-lg font-black text-[#fff3d6] shadow-lg outline-none transition active:translate-y-0.5 active:border-b-2 focus-visible:ring-4 focus-visible:ring-[#f2b134] hover:brightness-110 short:py-2";
const secondary =
  "w-full rounded-2xl border-2 border-[#c9973f] bg-[#fffaf0] px-5 py-2.5 text-base font-extrabold text-[#6b3414] outline-none transition hover:bg-[#fbeccb] focus-visible:ring-4 focus-visible:ring-[#f2b134] short:py-1.5";

export function MenuScreen({
  save,
  thumbs,
  touch,
  landscape,
  onStart,
  onContinue,
}: {
  save: SaveData;
  thumbs: Thumbs;
  touch: boolean;
  landscape: boolean;
  onStart: () => void;
  onContinue: () => void;
}) {
  const ref = useDelayedFocus();
  const steps = [
    { icon: <img src={thumbs.saltah} alt="" className="h-12 w-12 short:h-9 short:w-9" />, text: "خذ الطبق من المطبخ" },
    { icon: <img src={thumbs.tea} alt="" className="h-12 w-12 short:h-9 short:w-9" />, text: "قدّمه للطاولة قبل ما يزعلوا" },
    { icon: <NoteFan notes={[500, 1000]} className="h-12 items-center [&_img]:h-7 [&_img]:w-[60px] short:h-9" />, text: "اجمع الحساب بالريال اليمني" },
  ];
  return (
    <div
      className={cn(
        "pointer-events-none absolute z-30 flex justify-center p-3",
        landscape ? "inset-y-0 right-0 w-[min(470px,45%)] items-center" : "inset-x-0 bottom-0 h-[58%] items-end",
      )}
    >
      <Card crest={landscape}>
        <h1 className="font-display text-5xl leading-[1.35] font-bold text-[#8e2316] drop-shadow-[0_2px_0_#f1d18e] sm:text-6xl short:text-4xl">
          مطعم يمني
        </h1>
        <p className="text-sm font-bold text-[#9a6a3a]">ماكيت ثلاثي الأبعاد · كن أشطر مباشر في المطعم</p>

        <ol className="my-3 grid grid-cols-3 gap-2 short:my-2">
          {steps.map((s, i) => (
            <li key={i} className="flex flex-col items-center rounded-2xl bg-[#f6e7c4]/70 px-1 py-2 short:py-1">
              {s.icon}
              <span className="mt-1 text-xs leading-snug font-extrabold">{s.text}</span>
            </li>
          ))}
        </ol>

        <div className="space-y-2">
          <button ref={ref} type="button" className={primary} onClick={onStart}>
            <PlayIcon className="h-5 w-5 -scale-x-100" />
            ابدأ اللعب
          </button>
          {save.nextLevel > 1 && (
            <button type="button" className={secondary} onClick={onContinue}>
              أكمل من المستوى {ar(save.nextLevel)} · {getLevel(save.nextLevel).city}
            </button>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed font-bold text-[#8a6242] short:mt-2">
          {touch
            ? "حرّك بعصا التحكم والزر الأحمر، أو المس أي محطة أو طاولة ليمشي المباشر إليها."
            : "الأسهم / WASD للحركة · مسافة للأخذ والتقديم · Q للإرجاع · أو انقر بالفأرة على المحطات والطاولات."}
        </p>
        {save.best > 0 && (
          <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-black">
            <Coin className="h-5 w-5 text-[9px]" /> أعلى غلّة: {money(save.best)}
          </p>
        )}
      </Card>
    </div>
  );
}

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1d0c04]/45 p-4 short:p-2">
      {children}
    </div>
  );
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#e3c78f] bg-[#fffaf0] px-2 py-1.5">
      <div className="text-[11px] font-bold text-[#9a6a3a]">{label}</div>
      <div className="text-base font-black">{value}</div>
    </div>
  );
}

export function IntroScreen({ level, thumbs, onGo }: { level: number; thumbs: Thumbs; onGo: () => void }) {
  const ref = useDelayedFocus();
  const lv = getLevel(level);
  const featured = lv.newDish ? DISHES[lv.newDish] : null;
  return (
    <Backdrop>
      <Card>
        <span className="inline-block rounded-full bg-[#8e2316] px-3 py-0.5 text-xs font-extrabold text-[#ffe7b0]">
          المستوى {ar(lv.n)} · {lv.city}
        </span>
        <h2 className="font-display text-3xl leading-[1.5] font-bold text-[#8e2316] short:text-2xl">{lv.title}</h2>

        {featured ? (
          <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[#d9a94e] bg-[#f9eccc] p-2 text-right">
            <img src={thumbs[featured.id]} alt="" className="h-20 w-20 shrink-0 short:h-14 short:w-14" />
            <div>
              <div className="text-xs font-extrabold text-[#c0392b]">طبق جديد!</div>
              <div className="text-lg font-black">
                {featured.name} <span className="text-sm text-[#1f7a58]">{money(featured.price)}</span>
              </div>
              <div className="text-xs leading-snug font-bold text-[#8a6242]">{featured.blurb}</div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-1">
            {lv.dishes.map((d) => (
              <figure key={d} className="w-16">
                <img src={thumbs[d]} alt="" className="h-16 w-16 short:h-11 short:w-11" />
                <figcaption className="text-xs font-extrabold">
                  {DISHES[d].name}
                  <span className="block text-[11px] text-[#1f7a58]">{money(DISHES[d].price)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        <div className="my-3 grid grid-cols-3 gap-2 short:my-2">
          <Chip label="الطلبات" value={ar(lv.quota)} />
          <Chip label="الصينية" value={`${ar(lv.capacity)} أطباق`} />
          <Chip label="صبر الزبون" value={`${ar(Math.round(lv.patience))} ث`} />
        </div>
        <ul className="mb-3 space-y-0.5 text-sm font-bold text-[#7a4a24] short:mb-2 short:text-xs">
          {lv.notes.map((n) => (
            <li key={n}>✦ {n}</li>
          ))}
        </ul>
        <button ref={ref} type="button" className={primary} onClick={onGo}>
          يلّا نبدأ
        </button>
      </Card>
    </Backdrop>
  );
}

export function PauseScreen({
  onResume,
  onRestart,
  onMenu,
}: {
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
}) {
  const ref = useDelayedFocus();
  return (
    <Backdrop>
      <Card className="max-w-xs">
        <h2 className="font-display mb-3 text-3xl leading-[1.5] font-bold text-[#8e2316]">استراحة قهوة</h2>
        <div className="space-y-2">
          <button ref={ref} type="button" className={primary} onClick={onResume}>
            أكمل اللعب
          </button>
          <button type="button" className={secondary} onClick={onRestart}>
            أعد المستوى
          </button>
          <button type="button" className={secondary} onClick={onMenu}>
            القائمة الرئيسية
          </button>
        </div>
      </Card>
    </Backdrop>
  );
}

export function WonScreen({ hud, onNext, onMenu }: { hud: HudState; onNext: () => void; onMenu: () => void }) {
  const ref = useDelayedFocus();
  const { stats } = hud;
  const next = getLevel(hud.level + 1);
  const title = stats.stars === 3 ? "ما شاء الله عليك!" : stats.stars === 2 ? "أحسنت يا معلّم!" : "نجحت بالعافية!";
  return (
    <Backdrop>
      <Card>
        <h2 className="font-display text-3xl leading-[1.6] font-bold text-[#8e2316] short:text-2xl">{title}</h2>
        <div className="my-1 flex justify-center gap-1" dir="ltr" aria-label={`${stats.stars} نجوم`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="star-in" style={{ animationDelay: `${0.15 + i * 0.18}s` }}>
              <Star
                filled={i < stats.stars}
                className={cn("h-14 w-14 short:h-9 short:w-9", i === 1 && "-translate-y-2")}
              />
            </span>
          ))}
        </div>
        <div className="my-3 grid grid-cols-3 gap-2 short:my-2">
          <Chip label="دفع الزبائن" value={num(stats.earned)} />
          <Chip label="منها بقشيش" value={num(stats.tips)} />
          <Chip label="مكافأة المستوى" value={num(stats.bonus)} />
        </div>
        <NoteFan notes={toNotes(stats.earned + stats.bonus, 5)} className="mt-1 short:hidden" />
        <p className="mt-3 mb-3 text-2xl font-black short:my-2">{money(hud.score)}</p>
        <div className="space-y-2">
          <button ref={ref} type="button" className={primary} onClick={onNext}>
            إلى {next.city} · المستوى {ar(next.n)}
          </button>
          <button type="button" className={secondary} onClick={onMenu}>
            القائمة الرئيسية
          </button>
        </div>
      </Card>
    </Backdrop>
  );
}

export function LostScreen({
  hud,
  onRetry,
  onRestart,
  onMenu,
}: {
  hud: HudState;
  onRetry: () => void;
  onRestart: () => void;
  onMenu: () => void;
}) {
  const ref = useDelayedFocus();
  return (
    <Backdrop>
      <Card>
        <h2 className="font-display text-3xl leading-[1.6] font-bold text-[#8e2316]">طفش الزبائن!</h2>
        <p className="text-sm font-bold text-[#8a6242]">
          وصلت للمستوى {ar(hud.level)} في {getLevel(hud.level).city}
        </p>
        <p className="my-3 flex items-center justify-center gap-2 text-3xl font-black short:my-2">
          <Coin className="h-8 w-8 text-xs" /> {money(hud.score)}
        </p>
        <p className="mb-3 text-sm font-extrabold">أعلى غلّة: {money(hud.best)}</p>
        <div className="space-y-2">
          <button ref={ref} type="button" className={primary} onClick={onRetry}>
            أعد المستوى
          </button>
          {hud.level > 1 && (
            <button type="button" className={secondary} onClick={onRestart}>
              ابدأ من المستوى الأول
            </button>
          )}
          <button type="button" className={secondary} onClick={onMenu}>
            القائمة الرئيسية
          </button>
        </div>
      </Card>
    </Backdrop>
  );
}
