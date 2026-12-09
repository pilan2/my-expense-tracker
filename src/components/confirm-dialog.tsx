"use client";

import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ui";

// 휴대폰에서는 엄지가 닿는 화면 아래에서 올라오고, 넓은 화면에서는 가운데에 뜬다.
export const confirmSheetClass =
  "mx-0 mt-auto mb-0 w-full max-w-none rounded-t-3xl border border-line bg-surface p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-foreground shadow-card backdrop:bg-black/50 sm:m-auto sm:max-w-sm sm:rounded-3xl sm:pb-6";

export function ConfirmSheetBody({ message, confirmLabel = "확인", cancelLabel = "취소", danger = false, onConfirm, onCancel }: {
  message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <>
      <p className="mb-5 text-base leading-relaxed">{message}</p>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className={`${buttonClass("secondary")} flex-1`}>{cancelLabel}</button>
        <button type="button" onClick={onConfirm} className={`${buttonClass(danger ? "danger" : "primary")} flex-1`}>{confirmLabel}</button>
      </div>
    </>
  );
}

type ConfirmOptions = { confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type ConfirmRequest = ConfirmOptions & { message: string };

let openConfirm: ((request: ConfirmRequest) => Promise<boolean>) | null = null;

// window.confirm 대신 쓰는 앱 모양 확인창. 앱 화면이 아직 없으면 기본 확인창으로 대신한다.
export function askConfirm(message: string, options: ConfirmOptions = {}): Promise<boolean> {
  return openConfirm ? openConfirm({ message, ...options }) : Promise.resolve(window.confirm(message));
}

export function ConfirmDialogHost() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resolveRef = useRef<((result: boolean) => void) | null>(null);
  const [request, setRequest] = useState<ConfirmRequest | null>(null);

  function finish(result: boolean) {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    if (dialogRef.current?.open) dialogRef.current.close();
    setRequest(null);
    resolve?.(result);
  }

  useEffect(() => {
    openConfirm = (next) => new Promise<boolean>((resolve) => {
      resolveRef.current?.(false);
      resolveRef.current = resolve;
      setRequest(next);
    });
    return () => { openConfirm = null; resolveRef.current?.(false); resolveRef.current = null; };
  }, []);

  useEffect(() => {
    if (request && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [request]);

  // 뒤로가기 제스처·Esc로 닫혀도 "취소"로 처리한다.
  return (
    <dialog ref={dialogRef} onClose={() => finish(false)} className={confirmSheetClass}>
      {request && <ConfirmSheetBody {...request} onConfirm={() => finish(true)} onCancel={() => finish(false)} />}
    </dialog>
  );
}
