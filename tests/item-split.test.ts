import { test } from "node:test";
import assert from "node:assert/strict";
import { canMergePurchases, maxSplitQuantity, mergeMemos, splitShippingFee } from "../src/lib/item-split";

test("수량 나누기는 안 판 수량 안에서, 원래 품목에도 하나는 남게 한다", () => {
  assert.equal(maxSplitQuantity(3), 2);
  assert.equal(maxSplitQuantity(1), 0);
  assert.equal(maxSplitQuantity(0), 0);
});

test("배송비는 수량 비율로 나누고 남는 원 단위는 원래 품목에 남겨 합계를 지킨다", () => {
  assert.deepEqual(splitShippingFee(3000, 3, 1), { kept: 2000, moved: 1000 });
  assert.deepEqual(splitShippingFee(1000, 3, 1), { kept: 667, moved: 333 });
  assert.deepEqual(splitShippingFee(0, 2, 1), { kept: 0, moved: 0 });
});

test("같은 묶음에서 이름·단가·구매일·구매처가 같은 구매 건끼리만 다시 합칠 수 있다", () => {
  const base = { id: "a", productGroupId: "g", genre: "장르", character: "캐릭터", series: null, itemType: "스티커", detail: "스티커",
    price: 3000, purchasedAt: new Date("2026-12-01"), maker: "작가", organizer: null, purchaseLink: null };
  assert.ok(canMergePurchases(base, { ...base, id: "b", purchasedAt: new Date("2026-12-01") }));
  assert.ok(!canMergePurchases(base, base));
  assert.ok(!canMergePurchases(base, { ...base, id: "b", productGroupId: "other" }));
  assert.ok(!canMergePurchases({ ...base, productGroupId: null }, { ...base, id: "b", productGroupId: null }));
  assert.ok(!canMergePurchases(base, { ...base, id: "b", price: 3500 }));
  assert.ok(!canMergePurchases(base, { ...base, id: "b", purchasedAt: new Date("2026-12-02") }));
  assert.ok(!canMergePurchases(base, { ...base, id: "b", maker: "다른 작가" }));
});

test("합칠 때 메모는 다를 때만 이어 붙인다", () => {
  assert.equal(mergeMemos("포장 뜯음", "포장 뜯음"), "포장 뜯음");
  assert.equal(mergeMemos("포장 뜯음", "새것"), "포장 뜯음\n새것");
  assert.equal(mergeMemos(null, "새것"), "새것");
  assert.equal(mergeMemos("포장 뜯음", null), "포장 뜯음");
});
