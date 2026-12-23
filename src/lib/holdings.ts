import { holdPlanValues, type HoldPlan } from "@/lib/local/models";

export const holdPlanLabels: Record<HoldPlan, string> = { sell: "판매 예정", keep: "소장", used: "사용함" };
// 보유 계획을 고르는 모든 화면이 같은 선택지·순서를 쓴다. 빈 값은 미정.
export const holdPlanOptions: { value: HoldPlan | ""; label: string }[] = [
  { value: "", label: "미정" },
  ...holdPlanValues.map((value) => ({ value, label: holdPlanLabels[value] })),
];

export function parseHoldPlan(value: FormDataEntryValue | null): HoldPlan | null {
  return holdPlanValues.includes(value as HoldPlan) ? (value as HoldPlan) : null;
}

type Holding = {
  price: number | string | { toString(): string };
  shippingFee: number | string | { toString(): string };
  quantity: number;
  remainingQuantity: number;
  holdPlan: HoldPlan | null;
};

// 아직 남은 수량의 원가(단가 + 배송비 몫). 이미 판 수량은 판매 손익 쪽에서 따로 계산한다.
export function remainingCost(item: Holding) {
  if (item.remainingQuantity <= 0 || item.quantity <= 0) return 0;
  return Math.round((Number(item.price) + Number(item.shippingFee) / item.quantity) * item.remainingQuantity);
}

// 보유 중인 품목을 판매 예정·소장·미정으로 나눠 합한다. 사용함은 이미 써 버려 가진 물건이 아니므로
// 총액에서 빼고 따로 센다.
export function holdingSummary(items: Holding[]) {
  const bucket = () => ({ cost: 0, count: 0 });
  const result = {
    sell: bucket(),
    keep: bucket(),
    undecided: bucket(),
    used: bucket(),
  };
  for (const item of items) {
    if (item.remainingQuantity <= 0) continue;
    const cost = remainingCost(item);
    const target = item.holdPlan ? result[item.holdPlan] : result.undecided;
    target.cost += cost;
    target.count += 1;
  }
  return { ...result, total: result.sell.cost + result.keep.cost + result.undecided.cost };
}
