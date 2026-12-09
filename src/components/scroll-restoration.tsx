"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "@/lib/local/navigation";

// 뒤로가기가 브라우저 히스토리가 아니라 고정된 상위 페이지 링크로 이동하는 방식이라(nav.ts 참고),
// 브라우저가 원래 해주는 스크롤 위치 복원이 동작하지 않는다. 그래서 페이지별로 스크롤 위치를
// sessionStorage에 직접 기억해뒀다가, 같은 URL로 돌아오면 복원한다.
export function ScrollRestoration() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const key = `scroll:${pathname}?${searchParams.toString()}`;

  useEffect(() => {
    // 새 품목 등록은 이전 입력 위치와 관계없이 항상 맨 위에서 시작한다.
    const saved = pathname === "/items/new" ? null : sessionStorage.getItem(key);
    // 주소에 #앵커가 있으면(대시보드 → 구매 내역의 특정 날짜) 기억한 위치보다 앵커를 우선한다.
    const anchor = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    // 목록 끝 근처 앵커는 끝까지만 스크롤되므로 최대 위치로 제한해야 복원 루프가 바로 끝난다.
    const anchorTarget = () => anchor
      ? Math.min(anchor.getBoundingClientRect().top + window.scrollY - 16, document.documentElement.scrollHeight - window.innerHeight)
      : null;
    let target = saved ? Number(saved) : 0;

    let cancelled = false;
    let frame: number;
    let restoring = true;
    // 링크를 눌러 다른 페이지로 이동을 "시작"한 순간부터는, 그 뒤에 들어오는 scroll 이벤트를
    // 전부 무시한다. Next가 새 페이지로 DOM을 바꿔치기하는 과정에서 스크롤이 순간적으로
    // 0(또는 다른 값)으로 튀면서 "scroll" 이벤트가 한 번 더 발생하는데, 그걸 이 페이지의
    // 저장 리스너가 그대로 받아버리면 방금 눌렀을 때의 정확한 위치가 그 튄 값으로 덮어써진다.
    let leaving = false;
    const start = performance.now();

    function save(source: string) {
      if (restoring) return;
      if (leaving && source === "scroll") return;
      // 품목 검색처럼 화면을 다시 열지 않고 주소의 쿼리만 바꾸는 경우가 있어 현재 쿼리로 저장한다.
      // 다른 화면으로 넘어가는 중(경로가 달라진 뒤)의 scroll은 새 화면 키를 덮어쓰지 않게 원래 키를 쓴다.
      const liveKey = location.pathname === pathname ? `scroll:${pathname}?${new URLSearchParams(location.search).toString()}` : key;
      sessionStorage.setItem(liveKey, String(window.scrollY));
    }

    function tryScroll() {
      if (cancelled) return;
      target = anchorTarget() ?? target;
      window.scrollTo(0, target);
      const reached = Math.abs(window.scrollY - target) < 2;
      const timedOut = performance.now() - start > 2000;
      if (reached || timedOut) {
        restoring = false;
        return;
      }
      frame = requestAnimationFrame(tryScroll);
    }
    frame = requestAnimationFrame(tryScroll);

    const onScroll = () => save("scroll");
    window.addEventListener("scroll", onScroll, { passive: true });

    // 클릭이 링크(또는 링크 안의 요소)를 향한 것일 때만 "이동 시작"으로 보고, 그 시점의
    // 스크롤 위치를 확정 저장한 뒤 이후 scroll 이벤트를 무시한다. pointerdown은 스크롤
    // 제스처의 시작에도 걸리므로(모바일 터치 스크롤) 이걸로는 판단하지 않는다.
    function onClickCapture(e: MouseEvent) {
      const clickTarget = e.target;
      const anchor = clickTarget instanceof Element ? clickTarget.closest("a[href]") : null;
      // 지금 탭을 다시 눌러 맨 위로 올리는 링크는 화면을 떠나지 않으므로 계속 위치를 저장한다.
      if (!anchor || anchor.hasAttribute("data-scroll-top")) return;
      leaving = true;
      save("click-anchor");
    }
    document.addEventListener("click", onClickCapture, { capture: true });

    return () => {
      cancelled = true;
      restoring = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClickCapture, { capture: true });
    };
  }, [key, pathname]);

  return null;
}
