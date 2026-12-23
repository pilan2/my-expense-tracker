import { isShipmentOverdue } from "@/lib/dday";
import type { HoldPlan } from "@/lib/local/models";

export const itemStatusFilters = [
  { id: "all", label: "전체" },
  { id: "waiting", label: "발송 대기" },
  { id: "shipping", label: "배송중" },
  { id: "physical", label: "현물" },
  { id: "sold", label: "판매 완료" },
  { id: "shipping-fee", label: "배송비 미정" },
  { id: "sell", label: "판매 예정" },
  { id: "keep", label: "소장" },
  { id: "used", label: "사용함" },
  { id: "undecided", label: "계획 미정" },
] as const;
export type ItemStatusFilter = (typeof itemStatusFilters)[number]["id"];

type Filterable = {
  genre: string; character: string; series: string | null; itemType: string; detail: string;
  maker: string | null; organizer: string | null; memo: string | null;
  isPhysical: boolean; expectedShipDate: Date | null; shipDateApprox: boolean;
  hasOverseasShipping: boolean; remainingQuantity: number; holdPlan: HoldPlan | null;
};

export type ItemView = "list" | "grid";

// 장르·캐릭터로 좁히기와 "판매 예정·사용함 빼기"는 상태 필터와 함께 쓸 수 있다.
export type ItemNarrowing = { genre?: string | null; character?: string | null; hideSell?: boolean };
export type ItemFilter = ItemNarrowing & { q: string; status: ItemStatusFilter; view?: ItemView };

const holdPlanStatuses: ItemStatusFilter[] = ["sell", "keep", "used", "undecided"];
// 보유 계획으로 고른 상태에서는 "판매 예정·사용함 빼기"가 뜻이 없으므로 무시한다.
export const canHideSell = (status: ItemStatusFilter) => !holdPlanStatuses.includes(status);

// 이전 "배송비 미정만 보기" 링크(?pending=1)도 같은 필터로 연다.
export function parseItemFilter(searchParams: { q?: string; status?: string; pending?: string; view?: string; genre?: string; character?: string; hideSell?: string }) {
  const status = itemStatusFilters.some((filter) => filter.id === searchParams.status)
    ? (searchParams.status as ItemStatusFilter)
    : searchParams.pending === "1" ? "shipping-fee" : "all";
  // 주소에 보기 방식이 없으면 null을 돌려줘 화면이 기기에 기억된 설정을 쓰게 한다.
  const view: ItemView | null = searchParams.view === "grid" || searchParams.view === "list" ? searchParams.view : null;
  const genre = searchParams.genre || null;
  return {
    q: searchParams.q ?? "", status, view, genre,
    character: genre ? searchParams.character || null : null,
    // 주소에 없으면 null을 돌려줘 화면이 기기에 기억된 "판매 예정·사용함 빼기" 설정을 쓰게 한다.
    hideSell: searchParams.hideSell === "1" ? true : null,
  };
}

export function itemFilterHref({ q, status, view = "list", genre, character, hideSell }: ItemFilter) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (status !== "all") params.set("status", status);
  if (genre) params.set("genre", genre);
  if (genre && character) params.set("character", character);
  if (hideSell && canHideSell(status)) params.set("hideSell", "1");
  if (view === "grid") params.set("view", "grid");
  const query = params.toString();
  return query ? `/items?${query}` : "/items";
}

// 띄어쓰기·대소문자 차이로 못 찾는 일이 없도록 비교 전에 둘 다 정규화한다.
const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, "");

export function matchesItemFilter(item: Filterable, q: string, status: ItemStatusFilter, narrowing: ItemNarrowing = {}) {
  if (narrowing.genre && item.genre !== narrowing.genre) return false;
  if (narrowing.genre && narrowing.character && item.character !== narrowing.character) return false;
  // 곧 내보낼 것(판매 예정)과 이미 써 버린 것(사용함)을 빼고 지금 가진 물건만 본다.
  if (narrowing.hideSell && canHideSell(status) && (item.holdPlan === "sell" || item.holdPlan === "used")) return false;
  const query = normalize(q);
  if (query) {
    const text = [item.genre, item.character, item.series, item.itemType, item.detail, item.maker, item.organizer, item.memo]
      .filter(Boolean).join(" ");
    if (!normalize(text).includes(query)) return false;
  }
  const sold = item.remainingQuantity === 0;
  const shipping = !item.isPhysical && !!item.expectedShipDate && isShipmentOverdue(item.expectedShipDate, item.shipDateApprox);
  switch (status) {
    case "waiting": return !sold && !item.isPhysical && !shipping;
    case "shipping": return !sold && shipping;
    case "physical": return !sold && item.isPhysical;
    case "sold": return sold;
    case "shipping-fee": return item.hasOverseasShipping;
    // 보유 계획은 아직 남아 있는 품목에만 의미가 있다.
    case "sell": return !sold && item.holdPlan === "sell";
    case "keep": return !sold && item.holdPlan === "keep";
    case "used": return !sold && item.holdPlan === "used";
    case "undecided": return !sold && item.holdPlan === null;
    // 다 팔린 품목은 "판매 완료"에서만 보여 지금 가진 물건을 보기 쉽게 한다.
    default: return !sold;
  }
}
