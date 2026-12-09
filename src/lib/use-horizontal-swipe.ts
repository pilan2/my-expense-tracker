import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

const THRESHOLD = 60;

// 손가락으로 좌우로 밀어 이전/다음으로 넘긴다. 붙이는 요소에 touch-action: pan-y를 줘야
// 세로 스크롤은 브라우저가 처리(pointercancel)하고 가로 움직임만 여기로 들어온다.
export function useHorizontalSwipe({ onPrev, onNext, canPrev = true, canNext = true }: {
  onPrev: () => void; onNext: () => void; canPrev?: boolean; canNext?: boolean;
}) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const [offset, setOffset] = useState(0);

  function reset() {
    start.current = null;
    setOffset(0);
  }

  return {
    offset,
    handlers: {
      onPointerDown(event: PointerEvent) {
        swiped.current = false;
        if (event.pointerType === "mouse") return;
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
      },
      onPointerMove(event: PointerEvent) {
        const s = start.current;
        if (!s || event.pointerId !== s.id) return;
        const dx = event.clientX - s.x;
        if (Math.abs(dx) < Math.abs(event.clientY - s.y)) return;
        // 더 넘어갈 수 없는 쪽은 살짝만 따라와서 막혀 있다는 걸 손으로 느끼게 한다.
        const blocked = dx > 0 ? !canPrev : !canNext;
        setOffset(dx * (blocked ? 0.15 : 0.5));
      },
      onPointerUp(event: PointerEvent) {
        const s = start.current;
        if (!s || event.pointerId !== s.id) return reset();
        const dx = event.clientX - s.x, dy = event.clientY - s.y;
        reset();
        if (Math.abs(dx) < THRESHOLD || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        swiped.current = true;
        if (dx > 0 && canPrev) onPrev();
        if (dx < 0 && canNext) onNext();
      },
      onPointerCancel: reset,
      // 날짜 칸 링크 위에서 밀었을 때 손을 떼며 그 날짜로 들어가지 않게 막는다.
      onClickCapture(event: MouseEvent) {
        if (!swiped.current) return;
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
