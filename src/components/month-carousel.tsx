"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";

type Panel = { key: string; node: ReactNode } | null;
type Direction = "prev" | "next";
export type MonthCarouselHandle = { go: (direction: Direction) => void };

const GAP = 16;
const DURATION = 220;
type Phase = "idle" | "drag" | "settle" | Direction;

// 이전·이번·다음 달 내용을 옆으로 이어 붙여, 손가락을 따라 끌리다가 놓으면 그 달로 마저 넘어간다.
// 쉬고 있을 때는 이번 달만 그려 화면에 같은 내용이 두 번 있지 않게 하고, 끌기 시작할 때 양옆을 붙인다.
// 양옆은 달 key로 그려서 넘어간 뒤에도 같은 DOM이 그대로 가운데로 와 깜빡임 없이 이어진다.
export function MonthCarousel({ prev, current, next, onPrev, onNext, label, ref }: {
  prev: Panel; current: { key: string; node: ReactNode }; next: Panel;
  onPrev: () => void; onNext: () => void; label: string; ref?: Ref<MonthCarouselHandle>;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; id: number; t: number; width: number; axis: "x" | "y" | null } | null>(null);
  const swiped = useRef(false);
  const pending = useRef<{ timer: number; finish: () => void } | null>(null);
  const callbacks = useRef({ onPrev, onNext });
  useEffect(() => { callbacks.current = { onPrev, onNext }; });
  useEffect(() => () => { if (pending.current) clearTimeout(pending.current.timer); }, []);

  const duration = () => (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : DURATION);

  function schedule(finish: () => void) {
    const run = () => { pending.current = null; finish(); };
    pending.current = { timer: window.setTimeout(run, duration()), finish: run };
  }
  // 넘어가는 중에 다시 밀거나 누르면 앞의 넘김을 바로 끝내고 새 동작을 받는다.
  function flush() {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    p.finish();
  }
  function commit(direction: Direction) {
    if ((direction === "prev" && !prev) || (direction === "next" && !next)) return settle();
    setPhase(direction);
    schedule(() => {
      setPhase("idle");
      setDx(0);
      if (direction === "prev") callbacks.current.onPrev(); else callbacks.current.onNext();
    });
  }
  function settle() {
    setPhase("settle");
    setDx(0);
    schedule(() => setPhase("idle"));
  }

  useImperativeHandle(ref, () => ({ go(direction) { flush(); commit(direction); } }));

  const transform =
    phase === "drag" ? `translateX(${dx}px)`
    : phase === "prev" ? `translateX(calc(100% + ${GAP}px))`
    : phase === "next" ? `translateX(calc(-100% - ${GAP}px))`
    : phase === "settle" ? "translateX(0px)" : undefined;
  const showSides = phase !== "idle";

  return (
    <div role="group" aria-label={label} className="relative -m-1 touch-pan-y overflow-hidden p-1"
      onPointerDown={(event) => {
        swiped.current = false;
        if (event.pointerType === "mouse") return;
        flush();
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, t: performance.now(), width: event.currentTarget.getBoundingClientRect().width, axis: null };
      }}
      onPointerMove={(event) => {
        const s = start.current;
        if (!s || event.pointerId !== s.id) return;
        const moveX = event.clientX - s.x, moveY = event.clientY - s.y;
        if (!s.axis) {
          if (Math.abs(moveX) < 8 && Math.abs(moveY) < 8) return;
          s.axis = Math.abs(moveX) > Math.abs(moveY) ? "x" : "y";
        }
        if (s.axis !== "x") return;
        // 더 넘어갈 달이 없는 쪽은 조금만 끌려 막혀 있다는 걸 느끼게 한다.
        const blocked = moveX > 0 ? !prev : !next;
        setPhase("drag");
        setDx(blocked ? moveX * 0.25 : moveX);
      }}
      onPointerUp={(event) => {
        const s = start.current;
        start.current = null;
        if (!s || event.pointerId !== s.id || s.axis !== "x") return;
        const moveX = event.clientX - s.x;
        swiped.current = Math.abs(moveX) > 10;
        const flick = Math.abs(moveX) > 40 && performance.now() - s.t < 300;
        if (Math.abs(moveX) > s.width * 0.25 || flick) commit(moveX < 0 ? "next" : "prev");
        else settle();
      }}
      onPointerCancel={() => {
        start.current = null;
        if (phase === "drag") settle();
      }}
      // 날짜 칸·품목 링크 위에서 밀었을 때 손을 떼며 그 링크로 들어가지 않게 막는다.
      onClickCapture={(event) => {
        if (!swiped.current) return;
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className={`relative ${phase === "drag" || phase === "idle" ? "" : "transition-transform ease-out"}`}
        style={{ transform, transitionDuration: phase === "drag" || phase === "idle" ? undefined : `${duration()}ms` }}>
        {([[prev, -1], [current, 0], [next, 1]] as const).map(([panel, side]) => {
          if (!panel || (side !== 0 && !showSides)) return null;
          return side === 0 ? <div key={panel.key}>{panel.node}</div> : (
            <div key={panel.key} aria-hidden="true" inert className="absolute top-0 w-full"
              style={{ left: side < 0 ? `calc(-100% - ${GAP}px)` : `calc(100% + ${GAP}px)` }}>{panel.node}</div>
          );
        })}
      </div>
    </div>
  );
}
