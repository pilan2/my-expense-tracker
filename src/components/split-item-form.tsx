"use client";

import { useRef, useState } from "react";
import { LocalForm } from "@/components/local-form";
import { NumberInput } from "@/components/number-input";
import { splitItem } from "@/lib/actions/items";
import { maxSplitQuantity } from "@/lib/item-split";
import type { HoldPlan } from "@/lib/local/models";
import { buttonClass, inputClass } from "@/components/ui";

const planOptions = [
  { value: "", label: "미정" },
  { value: "sell", label: "판매 예정" },
  { value: "keep", label: "소장" },
];

export function SplitItemForm({ itemId, remaining, holdPlan }: { itemId: string; remaining: number; holdPlan: HoldPlan | null }) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  // 떼어낸 몫은 원래 품목과 같은 계획으로 시작해, 바꾸고 싶은 쪽만 고르면 되게 한다.
  const [plan, setPlan] = useState<string>(holdPlan ?? "");
  const max = maxSplitQuantity(remaining);
  if (max < 1) return null;
  return (
    <details ref={detailsRef} className="mt-3 rounded-xl border border-dashed border-line bg-background">
      <summary className="flex min-h-11 cursor-pointer items-center justify-center px-4 text-sm font-semibold text-accent-ink">수량 나누기</summary>
      <LocalForm action={async (data) => { await splitItem(itemId, data); if (detailsRef.current) detailsRef.current.open = false; }}
        className="flex flex-col gap-3 px-4 pb-4">
        <p className="text-sm text-muted">
          남은 수량 일부를 같은 물품의 다른 구매 건으로 떼어내 보유 계획을 따로 정해요. 배송비는 수량 비율로 나누고, 판매 기록은 이 품목에 남아요.
        </p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">따로 뺄 개수 (최대 {max}개)</span>
          <NumberInput name="splitQuantity" min={1} max={max} defaultValue={1} required className={inputClass} />
        </label>
        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium">떼어낸 몫의 보유 계획</span>
          <div role="group" aria-label="떼어낸 몫의 보유 계획" className="flex flex-wrap gap-2">
            {planOptions.map((option) => (
              <button key={option.value} type="button" aria-pressed={plan === option.value} onClick={() => setPlan(option.value)}
                className={`min-h-9 rounded-full border px-3.5 text-sm ${plan === option.value ? "border-accent bg-accent font-semibold text-on-accent" : "border-line bg-surface"}`}>
                {option.label}
              </button>
            ))}
          </div>
          <input type="hidden" name="holdPlan" value={plan} />
        </div>
        <button type="submit" className={`mt-1 ${buttonClass()}`}>나누기</button>
      </LocalForm>
    </details>
  );
}
