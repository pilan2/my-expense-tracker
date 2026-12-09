"use client";

import { useRef } from "react";
import { ConfirmSheetBody, confirmSheetClass } from "@/components/confirm-dialog";

export function ConfirmSubmitButton({
  confirmMessage,
  confirmLabel = "삭제",
  children,
  className,
}: {
  confirmMessage: string;
  confirmLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={(e) => {
          formRef.current = e.currentTarget.form;
          dialogRef.current?.showModal();
        }}
      >
        {children}
      </button>

      <dialog ref={dialogRef} className={confirmSheetClass}>
        <ConfirmSheetBody message={confirmMessage} danger confirmLabel={confirmLabel}
          onCancel={() => dialogRef.current?.close()}
          onConfirm={() => {
            dialogRef.current?.close();
            formRef.current?.requestSubmit();
          }} />
      </dialog>
    </>
  );
}
