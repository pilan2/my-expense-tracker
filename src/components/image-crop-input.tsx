"use client";

import { useEffect, useRef, useState } from "react";
import ReactCrop, { centerCrop, type Crop, type PercentCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { rotateImage, cropImageByPercent } from "@/lib/image-crop";
import { buttonClass, linkClass } from "@/components/ui";

type Stage = "closed" | "rotate" | "crop";

// 사진을 오래 누르면 휴대폰 브라우저가 복사·다운로드·공유 메뉴를 띄워 회전·자르기 손동작을 방해한다.
const noImageMenu = "select-none [-webkit-touch-callout:none] [-webkit-user-drag:none]";

// 사진을 고르면 바로 폼에 붙지 않고, 먼저 회전 각도를 정한 뒤(1단계), 그 결과물 위에서
// 자유 비율로 자른다(2단계). "적용"을 누르면 최종 결과를 hidden 파일 입력(name={name})에
// 넣어서, 폼 제출 시 이 결과물이 올라간다.
export function ImageCropInput({ name, className, initialFile, onFileChange }: { name: string; className?: string; initialFile?: File | null; onFileChange?: (file: File | null) => void }) {
  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [stage, setStage] = useState<Stage>("closed");
  const [rawImageSrc, setRawImageSrc] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [flatImageSrc, setFlatImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PercentCrop>();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [initialCleared, setInitialCleared] = useState(false);
  const previewRef = useRef<HTMLImageElement>(null);
  const hasPreview = Boolean(previewUrl || (initialFile && !initialCleared));

  useEffect(() => {
    if (!initialFile || initialCleared || previewUrl || !previewRef.current) return;
    const url = URL.createObjectURL(initialFile);
    previewRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [initialFile, initialCleared, previewUrl]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { if (rawImageSrc) URL.revokeObjectURL(rawImageSrc); }, [rawImageSrc]);
  useEffect(() => () => { if (flatImageSrc) URL.revokeObjectURL(flatImageSrc); }, [flatImageSrc]);

  function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setRawImageSrc(URL.createObjectURL(file));
    setRotation(0);
    setStage("rotate");
    dialogRef.current?.showModal();
    // 같은 파일을 다시 골라도 onChange가 다시 뜨도록 비워둔다.
    e.target.value = "";
  }

  async function confirmRotation() {
    if (!rawImageSrc) return;
    const blob = await rotateImage(rawImageSrc, rotation);
    setFlatImageSrc(URL.createObjectURL(blob));
    setCrop(undefined);
    setCompletedCrop(undefined);
    setStage("crop");
  }

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const { width, height } = e.currentTarget;
    const initialCrop = centerCrop({ unit: "%", width: 90, height: 90 }, width, height);
    setCrop(initialCrop);
    setCompletedCrop(initialCrop as PercentCrop);
  }

  async function applyCrop() {
    if (!flatImageSrc || !completedCrop) return;
    const blob = await cropImageByPercent(flatImageSrc, completedCrop);
    const file = new File([blob], "photo.jpg", { type: "image/jpeg" });

    const transfer = new DataTransfer();
    transfer.items.add(file);
    if (hiddenInputRef.current) hiddenInputRef.current.files = transfer.files;

    setPreviewUrl(URL.createObjectURL(blob));
    onFileChange?.(file);
    closeDialog();
  }

  function closeDialog() {
    dialogRef.current?.close();
    setStage("closed");
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={hiddenInputRef} type="file" name={name} className="hidden" />

      <div className="flex flex-wrap items-center gap-3">
        {hasPreview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img ref={previewRef} src={previewUrl ?? undefined} alt="선택한 사진" draggable={false} onContextMenu={(e) => e.preventDefault()}
            className={`h-24 w-24 rounded-md object-cover ${noImageMenu}`} />
        )}
        <label
          className={
            className ??
            `w-fit cursor-pointer ${buttonClass("secondary")}`
          }
        >
          {hasPreview ? "다시 선택" : "사진 선택"}
          <input type="file" accept="image/*" onChange={handlePick} className="hidden" />
        </label>
        {/* capture를 주면 휴대폰에서는 앨범 대신 카메라가 바로 열린다. 찍은 사진도 같은 회전·자르기를 거친다. */}
        <label className={className ?? `w-fit cursor-pointer ${buttonClass("secondary")}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          사진 찍기
          <input type="file" accept="image/*" capture="environment" onChange={handlePick} className="hidden" />
        </label>
        {hasPreview && <button type="button" className={linkClass} onClick={() => {
          if (hiddenInputRef.current) hiddenInputRef.current.value = "";
          setPreviewUrl(null); setInitialCleared(true); onFileChange?.(null);
        }}>선택한 사진 지우기</button>}
      </div>

      <dialog
        ref={dialogRef}
        onClose={() => setStage("closed")}
        onContextMenu={(e) => e.preventDefault()}
        className="m-auto w-full max-w-md rounded-md border border-neutral-200 bg-surface p-4 backdrop:bg-black/50 dark:border-neutral-700 dark:bg-neutral-900"
      >
        {stage === "rotate" && rawImageSrc && (
          <div className="flex flex-col gap-3">
            <div className="flex h-72 w-full items-center justify-center overflow-hidden rounded-md bg-neutral-100 dark:bg-neutral-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={rawImageSrc}
                alt=""
                draggable={false}
                style={{ transform: `rotate(${rotation}deg)` }}
                className={`max-h-full max-w-full object-contain transition-transform ${noImageMenu}`}
              />
            </div>
            <label className="flex flex-col gap-1 text-xs text-neutral-500">
              회전 ({rotation}도){rotation % 90 !== 0 ? " · 사진 밖 빈 모서리는 잘려요" : ""}
              <input
                type="range"
                min={-180}
                max={180}
                step={1}
                value={rotation}
                onChange={(e) => setRotation(Number(e.target.value))}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closeDialog}
                className={buttonClass("secondary")}
              >
                취소
              </button>
              <button
                type="button"
                onClick={confirmRotation}
                className={buttonClass()}
              >
                다음: 자르기
              </button>
            </div>
          </div>
        )}

        {stage === "crop" && flatImageSrc && (
          <div className="flex flex-col gap-3">
            <div className="flex max-h-[60vh] w-full items-center justify-center rounded-md bg-neutral-100 dark:bg-neutral-800">
              {/* keepSelection: 박스 바깥 빈 곳을 눌렀다 떼도 새 박스를 그리지 않고 지금 박스를 유지한다. */}
              <ReactCrop
                keepSelection
                minWidth={24}
                minHeight={24}
                className={noImageMenu}
                crop={crop}
                onChange={(_, percentCrop) => setCrop(percentCrop)}
                onComplete={(_, percentCrop) => setCompletedCrop(percentCrop)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={flatImageSrc}
                  alt=""
                  onLoad={handleImageLoad}
                  draggable={false}
                  className={noImageMenu}
                  style={{ maxHeight: "60vh", maxWidth: "100%", display: "block" }}
                />
              </ReactCrop>
            </div>
            <div className="flex justify-between gap-2">
              <button
                type="button"
                onClick={() => setStage("rotate")}
                className={buttonClass("ghost")}
              >
                ← 회전 다시
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeDialog}
                  className={buttonClass("secondary")}
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={applyCrop}
                  className={buttonClass()}
                >
                  적용
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
