import { test } from "node:test";
import assert from "node:assert/strict";
import { itemFilterHref, matchesItemFilter, parseItemFilter } from "../src/lib/item-filter";

const base = { genre: "장르", character: "캐릭터", series: null, itemType: "인형", detail: "겨울 키링", maker: "제작자A", organizer: null, memo: "선물용",
  isPhysical: false, expectedShipDate: new Date("2999-01-01"), shipDateApprox: false, hasOverseasShipping: false, remainingQuantity: 1, holdPlan: null as "sell" | "keep" | "used" | null };

test("품목 검색은 띄어쓰기·대소문자를 무시하고 여러 필드를 찾는다", () => {
  assert.ok(matchesItemFilter(base, "겨울키 링", "all"));
  assert.ok(matchesItemFilter(base, "제작자a", "all"));
  assert.ok(matchesItemFilter(base, "선물", "all"));
  assert.ok(!matchesItemFilter(base, "여름", "all"));
});

test("상태 필터: 발송 대기·배송중·현물·판매 완료·배송비 미정", () => {
  const shipping = { ...base, expectedShipDate: new Date("2000-01-01") };
  assert.ok(matchesItemFilter(base, "", "waiting") && !matchesItemFilter(base, "", "shipping"));
  assert.ok(matchesItemFilter(shipping, "", "shipping") && !matchesItemFilter(shipping, "", "waiting"));
  assert.ok(matchesItemFilter({ ...base, isPhysical: true }, "", "physical"));
  const sold = { ...base, isPhysical: true, remainingQuantity: 0 };
  assert.ok(matchesItemFilter(sold, "", "sold") && !matchesItemFilter(sold, "", "physical"));
  assert.ok(!matchesItemFilter(sold, "", "all") && matchesItemFilter(base, "", "all"));
  assert.ok(matchesItemFilter({ ...base, hasOverseasShipping: true }, "", "shipping-fee") && !matchesItemFilter(base, "", "shipping-fee"));
});

test("보유 계획 필터: 남아 있는 품목만 판매 예정·소장·미정으로 거른다", () => {
  assert.ok(matchesItemFilter({ ...base, holdPlan: "sell" }, "", "sell") && !matchesItemFilter({ ...base, holdPlan: "sell" }, "", "keep"));
  assert.ok(matchesItemFilter({ ...base, holdPlan: "keep" }, "", "keep"));
  assert.ok(matchesItemFilter(base, "", "undecided") && !matchesItemFilter({ ...base, holdPlan: "keep" }, "", "undecided"));
  assert.ok(!matchesItemFilter({ ...base, holdPlan: "keep", remainingQuantity: 0 }, "", "keep"));
  assert.ok(matchesItemFilter({ ...base, holdPlan: "used" }, "", "used") && !matchesItemFilter({ ...base, holdPlan: "used" }, "", "keep"));
});

test("주소 변환과 이전 배송비 미정 링크 호환", () => {
  assert.deepEqual(parseItemFilter({ pending: "1" }), { q: "", status: "shipping-fee", view: null, genre: null, character: null, hideSell: null });
  assert.deepEqual(parseItemFilter({ status: "모름", q: "키링", view: "grid" }), { q: "키링", status: "all", view: "grid", genre: null, character: null, hideSell: null });
  assert.equal(itemFilterHref({ q: "", status: "all", view: "grid" }), "/items?view=grid");
  assert.equal(itemFilterHref({ q: "", status: "all" }), "/items");
  assert.equal(itemFilterHref({ q: " 키링 ", status: "sold" }), "/items?q=%ED%82%A4%EB%A7%81&status=sold");
});

test("장르·캐릭터로 좁히기와 판매 예정·사용함 빼기는 상태 필터와 함께 쓴다", () => {
  const other = { ...base, genre: "다른장르", character: "다른캐릭터" };
  assert.ok(matchesItemFilter(base, "", "all", { genre: "장르" }) && !matchesItemFilter(other, "", "all", { genre: "장르" }));
  assert.ok(matchesItemFilter(base, "", "all", { genre: "장르", character: "캐릭터" }));
  assert.ok(!matchesItemFilter({ ...base, character: "또다른" }, "", "all", { genre: "장르", character: "캐릭터" }));
  const sell = { ...base, holdPlan: "sell" as const };
  assert.ok(!matchesItemFilter(sell, "", "all", { hideSell: true }) && matchesItemFilter(base, "", "all", { hideSell: true }));
  assert.ok(!matchesItemFilter({ ...sell, isPhysical: true }, "", "physical", { hideSell: true }));
  // 이미 써 버린 사용함도 함께 뺀다.
  assert.ok(!matchesItemFilter({ ...base, holdPlan: "used" }, "", "all", { hideSell: true }));
  assert.ok(matchesItemFilter({ ...base, holdPlan: "keep" }, "", "all", { hideSell: true }));
  // 판매 예정만 골라 보는 중이면 빼기는 무시한다.
  assert.ok(matchesItemFilter(sell, "", "sell", { hideSell: true }));
  assert.deepEqual(parseItemFilter({ genre: "장르", character: "캐릭터", hideSell: "1" }), { q: "", status: "all", view: null, genre: "장르", character: "캐릭터", hideSell: true });
  // 장르 없이 캐릭터만 온 주소는 캐릭터를 무시한다.
  assert.equal(parseItemFilter({ character: "캐릭터" }).character, null);
  assert.equal(itemFilterHref({ q: "", status: "physical", genre: "장르", character: "캐릭터", hideSell: true }),
    "/items?status=physical&genre=%EC%9E%A5%EB%A5%B4&character=%EC%BA%90%EB%A6%AD%ED%84%B0&hideSell=1");
  assert.equal(itemFilterHref({ q: "", status: "sell", hideSell: true }), "/items?status=sell");
});
