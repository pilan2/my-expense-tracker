import type { Item } from "@/lib/local/models";

// 판매 기록은 원래 품목에 남기므로 안 판 수량 안에서만 떼어내고, 보유 계획을 따로 정할 수 있게
// 원래 품목에도 안 판 것이 하나는 남게 한다.
export function maxSplitQuantity(remainingQuantity: number) {
  return Math.max(0, remainingQuantity - 1);
}

// 배송비는 수량 비율로 나누고, 나누어떨어지지 않는 원 단위는 원래 품목에 남겨 합계가 그대로이게 한다.
export function splitShippingFee(shippingFee: number, quantity: number, splitQuantity: number) {
  const moved = Math.floor((shippingFee * splitQuantity) / quantity);
  return { kept: shippingFee - moved, moved };
}

type Purchase = Pick<Item, "id" | "productGroupId" | "genre" | "character" | "series" | "itemType" | "detail" | "price" | "purchasedAt" | "maker" | "organizer" | "purchaseLink">;

// 나뉜 기록을 따로 남기지 않으므로, 같은 물품 묶음 안에서 이름·단가·구매일·구매처가 모두 같으면
// 한 번에 산 것을 나눈 구매 건으로 보고 다시 합칠 수 있게 한다.
export function canMergePurchases(a: Purchase, b: Purchase) {
  return a.id !== b.id && a.productGroupId !== null && a.productGroupId === b.productGroupId
    && a.genre === b.genre && a.character === b.character && a.series === b.series && a.itemType === b.itemType
    && a.detail === b.detail && a.price === b.price && a.purchasedAt?.getTime() === b.purchasedAt?.getTime()
    && a.maker === b.maker && a.organizer === b.organizer && a.purchaseLink === b.purchaseLink;
}

export function mergeMemos(target: string | null, source: string | null) {
  if (!source?.trim() || source.trim() === target?.trim()) return target;
  return target?.trim() ? `${target}\n${source}` : source;
}
