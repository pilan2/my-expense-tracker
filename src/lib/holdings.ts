import type { HoldPlan } from "@/lib/local/models";

export const holdPlanLabels: Record<HoldPlan, string> = { sell: "판매 예정", keep: "소장" };

type Holding = {
  price: number | string | { toString(): string };
  shippingFee: number | string | { toString(): string };
  quantity: number;
  remainingQuantity: number;
  holdPlan: HoldPlan | null;
  expectedSalePrice: number | null;
};

// 아직 남은 수량의 원가(단가 + 배송비 몫). 이미 판 수량은 판매 손익 쪽에서 따로 계산한다.
export function remainingCost(item: Holding) {
  if (item.remainingQuantity <= 0 || item.quantity <= 0) return 0;
  return Math.round((Number(item.price) + Number(item.shippingFee) / item.quantity) * item.remainingQuantity);
}

// 보유 중인 품목을 판매 예정·소장·미정으로 나눠 합한다. 예상 손익은 예상 판매가를 넣은 품목만으로 계산한다.
export function holdingSummary(items: Holding[]) {
  const bucket = () => ({ cost: 0, count: 0 });
  const result = {
    sell: { ...bucket(), expectedSale: 0, pricedCost: 0, pricedCount: 0 },
    keep: bucket(),
    undecided: bucket(),
  };
  for (const item of items) {
    if (item.remainingQuantity <= 0) continue;
    const cost = remainingCost(item);
    const target = item.holdPlan === "sell" ? result.sell : item.holdPlan === "keep" ? result.keep : result.undecided;
    target.cost += cost;
    target.count += 1;
    if (item.holdPlan === "sell" && item.expectedSalePrice !== null) {
      result.sell.expectedSale += item.expectedSalePrice * item.remainingQuantity;
      result.sell.pricedCost += cost;
      result.sell.pricedCount += 1;
    }
  }
  return { ...result, total: result.sell.cost + result.keep.cost + result.undecided.cost };
}
