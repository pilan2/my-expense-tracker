import Link from "@/lib/local/navigation";
import { getItems } from "@/lib/items";
import { holdingSummary } from "@/lib/holdings";
import { won, signedWon } from "@/lib/money";
import { cardClass, profitColor } from "@/components/ui";

// 아직 안 판 품목의 원가를 판매 예정(돌려받을 수 있는 돈)·소장(계속 가질 물건에 쓴 돈)·미정으로 나눠 보여준다.
export function HoldingsSummary() {
  const summary = holdingSummary(getItems());
  if (summary.total === 0) return null;
  const { sell, keep, undecided } = summary;
  const expectedProfit = sell.expectedSale - sell.pricedCost;
  const rowClass = "flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-surface-soft";
  return (
    <section aria-label="보유 중인 품목" className={cardClass}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">보유 중인 품목</h2>
        <span className="font-semibold">{won(summary.total)}</span>
      </div>
      <ul className="-mx-3 flex flex-col">
        <li>
          <Link href="/items?status=sell" className={rowClass}>
            <span className="flex flex-col">
              <span className="font-medium">판매 예정 <span className="text-sm text-muted">{sell.count}개</span></span>
              {sell.pricedCount > 0 ? (
                <span className="text-sm text-muted">
                  예상 판매 {won(sell.expectedSale)}{" "}
                  <span className={`font-semibold ${profitColor(expectedProfit)}`}>(예상 {signedWon(expectedProfit)})</span>
                  {sell.pricedCount < sell.count ? ` · 판매가 미입력 ${sell.count - sell.pricedCount}개` : ""}
                </span>
              ) : sell.count > 0 ? <span className="text-sm text-muted">예상 판매가를 넣으면 예상 손익이 보여요</span> : null}
            </span>
            <span className="shrink-0 font-semibold">{won(sell.cost)}</span>
          </Link>
        </li>
        <li>
          <Link href="/items?status=keep" className={rowClass}>
            <span className="font-medium">소장 <span className="text-sm text-muted">{keep.count}개</span></span>
            <span className="shrink-0 font-semibold">{won(keep.cost)}</span>
          </Link>
        </li>
        {undecided.count > 0 && (
          <li>
            <Link href="/items?status=undecided" className={rowClass}>
              <span className="font-medium">미정 <span className="text-sm text-muted">{undecided.count}개</span></span>
              <span className="shrink-0 font-semibold">{won(undecided.cost)}</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
