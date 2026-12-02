import { test } from "node:test";
import assert from "node:assert/strict";
import { holdingSummary, remainingCost } from "../src/lib/holdings";

const base = { price: 10000, shippingFee: 3000, quantity: 3, remainingQuantity: 3, holdPlan: null, expectedSalePrice: null };

test("보유 중인 품목은 남은 수량의 원가만 판매 예정·소장·미정으로 나눈다", () => {
  assert.equal(remainingCost({ ...base, remainingQuantity: 2 }), 22000);
  const summary = holdingSummary([
    { ...base, holdPlan: "sell", expectedSalePrice: 15000, remainingQuantity: 2 },
    { ...base, holdPlan: "sell" },
    { ...base, holdPlan: "keep" },
    { ...base },
    { ...base, holdPlan: "keep", remainingQuantity: 0 },
  ]);
  assert.deepEqual(summary.sell, { cost: 55000, count: 2, expectedSale: 30000, pricedCost: 22000, pricedCount: 1 });
  assert.deepEqual(summary.keep, { cost: 33000, count: 1 });
  assert.deepEqual(summary.undecided, { cost: 33000, count: 1 });
  assert.equal(summary.total, 121000);
});

test("보유 계획 이전 저장본·백업은 미정으로 읽고, 잘못된 계획 값은 거절한다", async () => {
  const { emptyData, upgradeStoredData, normalizeRow } = await import("../src/lib/local/models");
  const { createRepository } = await import("../src/lib/local/repository");
  const { parseBackup } = await import("../src/lib/local/backup");
  const data = emptyData(), db = createRepository(() => data, true);
  db.item.create({ data: { genre: "장르", character: "캐릭터", itemType: "인형", detail: "예전 품목", quantity: 1, price: 1000 } });
  const old = JSON.parse(JSON.stringify(data));
  for (const item of old.item) { delete item.holdPlan; delete item.expectedSalePrice; }
  assert.equal(upgradeStoredData(old).item[0].holdPlan, null);
  const parsed = parseBackup({ schemaVersion: 3, exportedAt: "", data: old, images: {} });
  assert.equal(parsed.data.item[0].holdPlan, null);
  assert.equal(parsed.data.item[0].expectedSalePrice, null);
  assert.throws(() => normalizeRow("item", { ...data.item[0], holdPlan: "maybe" }), /보유 계획/);
  assert.equal(normalizeRow("item", { ...data.item[0], holdPlan: "sell", expectedSalePrice: 15000 }).expectedSalePrice, 15000);
});
