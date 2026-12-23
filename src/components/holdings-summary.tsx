import Link from "@/lib/local/navigation";
import { getItems } from "@/lib/items";
import { holdingSummary } from "@/lib/holdings";
import { won } from "@/lib/money";
import { cardClass } from "@/components/ui";

// 아직 안 판 품목의 원가를 판매 예정(돌려받을 수 있는 돈)·소장(계속 가질 물건에 쓴 돈)·미정으로 나눠 보여준다.
// 사용함은 이미 써 버린 물건이라 총액에 넣지 않고 아래에 따로 보여준다.
export function HoldingsSummary() {
  const summary = holdingSummary(getItems());
  if (summary.total === 0 && summary.used.count === 0) return null;
  const { sell, keep, undecided, used } = summary;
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
            <span className="font-medium">판매 예정 <span className="text-sm text-muted">{sell.count}개</span></span>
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
        {used.count > 0 && (
          <li className="mt-1 border-t border-line pt-1">
            <Link href="/items?status=used" className={`${rowClass} text-muted`}>
              <span className="font-medium">사용함 <span className="text-sm">{used.count}개 · 총액 제외</span></span>
              <span className="shrink-0">{won(used.cost)}</span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
