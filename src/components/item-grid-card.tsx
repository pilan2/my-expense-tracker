import Link from "@/lib/local/navigation";
import { ItemThumb, HoldPlanTag } from "@/components/item-card";
import type { HoldPlan } from "@/lib/local/models";
import { itemStatusChip } from "@/lib/item-status";
import { won } from "@/lib/money";
import { chipClass, itemTypeChipClass } from "@/components/ui";

type GridItem = {
  id: string; detail: string; imageUrl?: string | null;
  price: number | string | { toString(): string }; quantity: number; remainingQuantity: number;
  shippingFee: number | string | { toString(): string }; hasOverseasShipping: boolean;
  isPhysical: boolean; expectedShipDate: Date | null; shipDateApprox: boolean; holdPlan?: HoldPlan | null;
};

// 사진 그리드 한 칸. 한 줄에 세 칸이 들어가 폭이 좁으므로, 시리즈·물품 종류는 섹션 제목에 맡기고
// 이름·금액·배송비만 작게 쌓는다.
// 종류 제목 없이 여러 종류가 이어 붙는 그리드라 종류는 사진 위 칩(typeTag)으로 보여준다.
export function ItemGridCard({ item, href, typeTag }: { item: GridItem; href: string; typeTag?: string }) {
  // 현물은 대부분 품목의 기본 상태라 사진 위에 띄우면 칩만 많아진다. 발송일·배송중처럼 눈여겨볼 상태만 남긴다.
  const chip = itemStatusChip(item);
  const status = chip?.kind === "have" ? null : chip;
  const shippingFee = Number(item.shippingFee);
  return (
    <Link href={href} className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card hover:opacity-80">
      <span className="relative block">
        <ItemThumb imageUrl={item.imageUrl} name={item.detail} seed={item.detail} className="aspect-square w-full text-2xl" />
        {status && <span className={`absolute top-1.5 left-1.5 max-w-[calc(100%-0.75rem)] overflow-hidden text-ellipsis px-1.5! text-[11px]! ${chipClass(status.kind)}`}>{status.label}</span>}
        {typeTag && <span className={`absolute bottom-1.5 left-1.5 max-w-[calc(100%-0.75rem)] overflow-hidden text-ellipsis bg-surface/90 px-1.5 py-0.5 text-[11px] ${itemTypeChipClass}`}>{typeTag}</span>}
      </span>
      <span className="flex flex-col gap-0.5 px-2 pt-1.5 pb-2">
        <span className="truncate text-xs font-semibold">{item.detail}</span>
        <span className="truncate text-xs font-semibold">{won(Number(item.price) * item.quantity)}</span>
        {item.hasOverseasShipping ? (
          <span className={`self-start px-1.5! text-[11px]! ${chipClass("fee")}`}>배송비 미정</span>
        ) : shippingFee > 0 ? (
          <span className="truncate text-[11px] text-muted">배송비 {won(shippingFee)}</span>
        ) : null}
        {item.holdPlan && item.remainingQuantity > 0 && <span className="mt-0.5 self-start"><HoldPlanTag plan={item.holdPlan} /></span>}
      </span>
    </Link>
  );
}
