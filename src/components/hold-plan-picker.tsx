"use client";

import { LocalForm } from "@/components/local-form";
import { setHoldPlan } from "@/lib/actions/items";
import type { HoldPlan } from "@/lib/local/models";

const options = [
  { value: "", label: "미정" },
  { value: "sell", label: "판매 예정" },
  { value: "keep", label: "소장" },
];

// 상세 화면에서 누르면 바로 저장되는 보유 계획 선택.
export function HoldPlanPicker({ itemId, plan }: { itemId: string; plan: HoldPlan | null }) {
  // 공통 폼은 눌린 버튼의 값을 보내지 않으므로, 선택지마다 숨은 값을 가진 작은 폼으로 둔다.
  return (
    <div role="group" aria-label="보유 계획" className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = (plan ?? "") === option.value;
        return (
          <LocalForm key={option.value} action={setHoldPlan.bind(null, itemId)}>
            <input type="hidden" name="holdPlan" value={option.value} />
            <button type="submit" aria-pressed={active}
              className={`min-h-9 rounded-full border px-3.5 text-sm ${active ? "border-accent bg-accent font-semibold text-on-accent" : "border-line bg-surface"}`}>
              {option.label}
            </button>
          </LocalForm>
        );
      })}
    </div>
  );
}
