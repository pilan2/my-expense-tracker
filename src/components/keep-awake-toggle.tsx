"use client";

import { useEffect, useState } from "react";

const KEY = "event-keep-awake";

function readPreference() {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}

// 행사장에서 체크리스트를 보며 돌아다닐 때 화면이 꺼지지 않게 한다. 배터리를 쓰므로 자동으로
// 켜지 않고 사용자가 켠 경우에만, 그리고 이 화면에 있는 동안만 유지한다.
export function KeepAwakeToggle() {
  const [supported] = useState(() => typeof navigator !== "undefined" && "wakeLock" in navigator);
  const [on, setOn] = useState(readPreference);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!supported || !on) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    async function acquire() {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) { void next.release(); return; }
        sentinel = next;
        setFailed(false);
      } catch {
        setFailed(true);
      }
    }
    // 다른 앱으로 갔다 오면 브라우저가 잠금을 풀어 버리므로 돌아올 때 다시 요청한다.
    const onVisible = () => { void acquire(); };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, [supported, on]);

  if (!supported) return null;
  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" aria-pressed={on} onClick={() => {
        const next = !on;
        setOn(next);
        try { localStorage.setItem(KEY, next ? "1" : "0"); } catch { /* 기억은 못 해도 지금 화면에서는 동작한다. */ }
      }} className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm ${on ? "border-accent bg-accent font-semibold text-on-accent" : "border-line bg-surface"}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
        화면 켜두기
      </button>
      {on && failed && <p className="text-xs text-warn">이 기기에서는 화면 켜두기를 쓸 수 없어요.</p>}
    </div>
  );
}
