import { useEffect, useRef, useState } from "react";
import Hud from "./components/Hud";
import { Qamariya } from "./components/Icons";
import { IntroScreen, LostScreen, MenuScreen, PauseScreen, WonScreen } from "./components/Screens";
import TouchControls from "./components/TouchControls";
import type { DishId } from "./game/data";
import { Game, loadSave, type HudState } from "./game/Game";
import { renderDishThumbnails } from "./game/models/dishes";

function useTouch() {
  const [touch, setTouch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") setTouch(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.code.startsWith("Arrow") || e.code.startsWith("Key")) setTouch(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return touch;
}

function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [thumbs, setThumbs] = useState<Record<DishId, string> | null>(null);
  const [failed, setFailed] = useState(false);
  const touch = useTouch();
  const { w, h } = useViewport();

  useEffect(() => {
    let disposed = false;
    let instance: Game | null = null;
    (async () => {
      try {
        await Promise.all([
          document.fonts.load('700 80px "Aref Ruqaa"', "مطعم يمني"),
          document.fonts.load('800 40px "Tajawal"', "سلتة"),
          document.fonts.load('700 40px "Tajawal"', "مندي"),
        ]);
      } catch {
        /* fall back to system fonts */
      }
      if (disposed || !hostRef.current) return;
      try {
        const pictures = renderDishThumbnails();
        instance = new Game(hostRef.current, pictures, setHud);
        setThumbs(pictures);
        setGame(instance);
      } catch (err) {
        console.error(err);
        setFailed(true);
      }
    })();
    return () => {
      disposed = true;
      instance?.dispose();
    };
  }, []);

  useEffect(() => {
    game?.setTouch(touch);
  }, [game, touch]);

  const phase = hud?.phase;

  return (
    <main
      className="relative h-dvh w-full touch-none overflow-hidden bg-[#2a150b] select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={hostRef} className="absolute inset-0" />
      <div className="vignette pointer-events-none absolute inset-0" />

      {(!game || !hud || !thumbs) && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-[#2a150b] text-center text-[#ffe9bd]">
          <Qamariya className="w-48 animate-pulse" />
          <h1 className="font-display text-4xl leading-normal font-bold">مطعم يمني</h1>
          <p className="max-w-xs px-4 text-sm font-bold">
            {failed ? "تعذّر تشغيل الرسوميات ثلاثية الأبعاد. تأكد أن متصفحك يدعم WebGL." : "نجهّز التنور ونسخّن المدرة…"}
          </p>
        </div>
      )}

      {game && hud && thumbs && (
        <>
          {phase === "menu" && (
            <MenuScreen
              save={loadSave()}
              thumbs={thumbs}
              touch={touch}
              landscape={w > h * 1.05}
              onStart={() => game.startLevel(1, 0)}
              onContinue={() => {
                const save = loadSave();
                game.startLevel(save.nextLevel, save.score);
              }}
            />
          )}

          {(phase === "playing" || phase === "paused") && (
            <Hud
              hud={hud}
              thumbs={thumbs}
              touch={touch}
              onPause={() => game.togglePause()}
              onMute={() => game.toggleMute()}
              onDrop={(i) => game.dropItem(i)}
            />
          )}

          {phase === "playing" && touch && (
            <TouchControls
              onStick={(x, z) => game.setStick(x, z)}
              onAction={() => game.action()}
              ready={!!hud.prompt}
            />
          )}

          {phase === "intro" && <IntroScreen level={hud.level} thumbs={thumbs} onGo={() => game.begin()} />}

          {phase === "paused" && (
            <PauseScreen
              onResume={() => game.togglePause()}
              onRestart={() => game.restartLevel()}
              onMenu={() => game.toMenu()}
            />
          )}

          {phase === "won" && <WonScreen hud={hud} onNext={() => game.nextLevel()} onMenu={() => game.toMenu()} />}

          {phase === "lost" && (
            <LostScreen
              hud={hud}
              onRetry={() => game.restartLevel()}
              onRestart={() => game.startLevel(1, 0)}
              onMenu={() => game.toMenu()}
            />
          )}
        </>
      )}
    </main>
  );
}
