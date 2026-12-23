import { test, expect, type Page, type Locator } from "@playwright/test";
import { emptyData } from "../../src/lib/local/models";
import { createRepository } from "../../src/lib/local/repository";

const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2ioAAAAASUVORK5CYII=";
function fixture(setup?: (db: ReturnType<typeof createRepository>) => void) {
  const data = emptyData(), db = createRepository(() => data, true);
  const genre = db.genre.create({ data: { name: "장르" } });
  db.character.create({ data: { name: "캐릭터", genreId: genre.id } });
  db.itemType.create({ data: { name: "인형" } });
  const group = db.shippingGroup.create({ data: { id: "group-1", label: "함께 발송" } });
  db.item.create({ data: { id: "item-1", genre: "장르", character: "캐릭터", itemType: "인형", detail: "원래 품목", quantity: 3, price: 10000, hasOverseasShipping: true, purchasedAt: new Date(), expectedShipDate: new Date("2030-10-01"), shipDateApprox: true, shippingGroupId: group.id, imageUrl: "local-image:photo-1" } });
  const event = db.event.create({ data: { id: "event-1", name: "테스트 행사" } });
  db.eventChecklistItem.create({ data: { eventId: event.id, itemId: "item-1", booth: "A-01", label: "수령", type: "PICKUP" } });
  setup?.(db);
  return { schemaVersion: 2, exportedAt: new Date().toISOString(), data, images: { "local-image:photo-1": photo } };
}
// 실제 손가락처럼 touch 포인터 이벤트로 좌우(dx)·세로(dy)로 민다.
async function swipeOn(target: Locator, dx: number, dy = 0) {
  const box = (await target.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + Math.min(box.height / 2, 100);
  const init = { pointerType: "touch", pointerId: 7, isPrimary: true };
  await target.dispatchEvent("pointerdown", { ...init, clientX: x, clientY: y });
  await target.dispatchEvent("pointermove", { ...init, clientX: x + dx / 2, clientY: y + dy / 2 });
  await target.dispatchEvent("pointerup", { ...init, clientX: x + dx, clientY: y + dy });
}
const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "주 메뉴" }).getByRole("link", { name, exact: true });
async function importFixture(page: Page, setup?: Parameters<typeof fixture>[0]) {
  const backup = fixture(setup);
  await page.goto("/backup");
  await page.getByLabel("백업 파일").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText(`품목 ${backup.data.item.length}개 · 판매 0개 · 행사 1개 · 체크리스트 1개 · 사진 1개`)).toBeVisible();
  await page.getByRole("button", { name: "불러오기 (기존 데이터 교체)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "교체하기", exact: true }).click();
  await expect(page.getByText("백업을 이 기기에 저장했습니다.")).toBeVisible();
  // 오프라인 준비 완료는 화면에 표시하지 않으므로 서비스 워커가 활성화될 때까지 직접 기다린다.
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.ready).active), undefined, { timeout: 30000 });
}

test("모바일: 전체 백업 복원 후 오프라인 조회·등록·판매·행사·통계·사진·재시작", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await importFixture(page);
  await context.setOffline(true);
  const dataRequests: string[] = [];
  page.on("request", request => { if (request.method() !== "GET" || request.url().includes("/api/")) dataRequests.push(request.url()); });
  await tab(page, "홈").click();
  await page.getByRole("link", { name: "+ 품목 등록" }).click();
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("오프라인 새 품목");
  await page.locator('input[name="price"]').fill("2.5");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  await page.getByRole("link").filter({ hasText: "오프라인 새 품목" }).click();
  await page.getByText("+ 판매 기록 추가").click();
  await page.locator('input[name="saleAmount"]').fill("3");
  await page.getByRole("button", { name: "판매 등록", exact: true }).click();
  await expect(page.getByText("모두 판매되었습니다.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("모두 판매되었습니다.")).toBeVisible();
  // 행사는 자주 안 가서 하단 탭 대신 더보기 안에 있다.
  await tab(page, "더보기").click();
  await page.getByRole("link").filter({ hasText: "행사 체크리스트" }).click();
  await page.getByRole("link").filter({ hasText: "테스트 행사" }).click();
  await page.getByRole("button", { name: "완료 체크" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "체크만 하기", exact: true }).click();
  await expect(page.getByRole("button", { name: "완료 체크" })).toHaveText("☑");
  await page.getByRole("link", { name: "상세보기 →" }).click();
  await expect(page.locator('img').first()).toBeVisible();
  await expect.poll(() => page.locator('img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await page.getByRole("link", { name: "함께 발송 →" }).click();
  await expect(page.getByRole("heading", { name: "함께 발송" })).toBeVisible();
  await tab(page, "홈").click();
  await expect(page.getByText("55,000원", { exact: true }).first()).toBeVisible();
  await tab(page, "통계").click();
  await expect(page.getByRole("heading", { name: "전체 월별 추이" })).toBeVisible();
  // 통계는 탭 첫 화면이라 뒤로가기가 없다.
  await expect(page.getByRole("link", { name: "← 뒤로가기" })).toHaveCount(0);
  await tab(page, "더보기").click();
  await page.getByRole("link").filter({ hasText: "백업 및 기기 저장" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "다운로드", exact: true }).click();
  const download = await downloading;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = []; for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const backup = JSON.parse(Buffer.concat(chunks).toString());
  expect(backup.data.item).toHaveLength(2);
  expect(backup.data.sale).toHaveLength(1);
  expect(backup.data.eventChecklistItem[0].checked).toBe(true);
  expect(backup.images["local-image:photo-1"]).toBe(photo);
  expect(dataRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test("손상된 백업 거절, 다른 탭 갱신, 기기별 데이터 분리", async ({ page, context, browser }) => {
  await importFixture(page);
  await page.getByLabel("백업 파일").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from('{"schemaVersion":2,"data":{},"images":{}}') });
  await expect(page.getByRole("alert").filter({ hasText: "목록이 없습니다" })).toContainText("목록이 없습니다");
  await expect(page.getByRole("button", { name: "불러오기 (기존 데이터 교체)" })).toBeDisabled();
  const other = await context.newPage();
  await other.goto("/items/item-1");
  await expect(other.getByText("원래 품목", { exact: true })).toBeVisible();
  await page.goto("/items/item-1?mode=edit");
  await page.getByLabel("물품 세부사항").fill("다른 탭에서도 갱신");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(other.getByText("다른 탭에서도 갱신", { exact: true })).toBeVisible();
  const isolated = await browser.newContext();
  const isolatedPage = await isolated.newPage();
  await isolatedPage.goto("http://localhost:3100/items");
  await expect(isolatedPage.getByText("등록된 품목이 없습니다.")).toBeVisible();
  await isolated.close();
});

test("카탈로그 이름 변경, 배송비 배분, 묶음 판매와 삭제 확인", async ({ page }) => {
  await importFixture(page);
  await page.goto("/catalog");
  await page.getByRole("button", { name: '"장르" 이름 수정', exact: true }).click();
  const rename = page.locator('form').filter({ has: page.getByRole("button", { name: "저장", exact: true }) });
  await rename.locator('input[name="name"]').fill("새 장르");
  await rename.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "새 장르" })).toBeVisible();
  await page.goto("/items/item-1");
  await expect(page.getByText("새 장르 · 캐릭터", { exact: true })).toBeVisible();
  await page.goto("/items/new");
  await page.getByRole("button", { name: "새 장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("묶음 품목");
  await page.locator('input[name="price"]').fill("2");
  await page.getByLabel("이후 배송비 계산 필요").check();
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^배송비 미정 \\d") }).click();
  await page.getByRole("button", { name: "배송비 나누기", exact: true }).click();
  for (const checkbox of await page.locator('input[name="itemIds"]').all()) await checkbox.check();
  await page.locator('input[name="totalShippingFee"]').fill("0.3");
  await page.getByRole("button", { name: "배송비 나누기", exact: true }).click();
  await expect(page.getByText("배송비 미정인 품목이 없습니다.")).toBeVisible();
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^전체 \\d") }).click();
  await expect(page.getByText(/2,250원/)).toBeVisible();
  await expect(page.getByText(/750원/)).toBeVisible();
  await page.getByRole("button", { name: "묶음 판매", exact: true }).click();
  for (const checkbox of await page.locator('input[name="itemIds"]').all()) await checkbox.check();
  await page.getByRole("button", { name: "선택 완료 →" }).click();
  await page.locator('input[name="totalSaleAmount"]').fill("4");
  await page.getByRole("button", { name: "판매 등록", exact: true }).click();
  // 다 팔린 품목은 "전체"에서 빠지고 "판매 완료" 필터에서만 보인다.
  await expect(page.getByText("조건에 맞는 품목이 없습니다.")).toBeVisible();
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^판매 완료 \\d") }).click();
  await expect(page.locator("li").getByText("판매 완료", { exact: true })).toHaveCount(2);
  await page.getByRole("link").filter({ hasText: "원래 품목" }).click();
  await page.getByRole("button", { name: "이 품목 삭제", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제", exact: true }).click();
  await expect(page.getByText("원래 품목", { exact: true })).toHaveCount(0);
  await page.goto("/events/event-1");
  await expect(page.getByText("아직 등록한 항목이 없습니다.")).toBeVisible();
});

test("행사만 복구: 모바일 기존 품목·사진 유지, 재선택 시 중복 방지", async ({ page }) => {
  await importFixture(page);
  const source = fixture();
  const file = {
    format: "expense-tracker-events", schemaVersion: 1,
    event: source.data.event.map(row => ({ ...row, id: "recovered-event", name: "복구된 행사" })),
    eventChecklistItem: source.data.eventChecklistItem.map(row => ({ ...row, id: "recovered-entry", eventId: "recovered-event" })),
  };
  const input = { name: "events.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) };
  await page.getByLabel("행사 복구 파일").setInputFiles(input);
  await expect(page.getByText("추가할 행사 1개 · 체크리스트 1개 · 이미 있는 행사 0개")).toBeVisible();
  await page.getByRole("button", { name: "행사만 추가", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "추가하기", exact: true }).click();
  await expect(page.getByText("행사 1개 · 체크리스트 1개를 추가했습니다. 기존 행사 0개는 유지했습니다.")).toBeVisible();
  await page.getByLabel("행사 복구 파일").setInputFiles(input);
  await expect(page.getByText("추가할 행사 0개 · 체크리스트 0개 · 이미 있는 행사 1개")).toBeVisible();
  await expect(page.getByRole("button", { name: "행사만 추가", exact: true })).toBeDisabled();
  await page.goto("/more");
  await page.getByRole("link").filter({ hasText: "행사 체크리스트" }).click();
  await expect(page.getByText("복구된 행사", { exact: true })).toBeVisible();
  await expect(page.getByText("테스트 행사", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("link").filter({ hasText: "복구된 행사" }).click();
  await expect(page.getByRole("button", { name: "완료 체크" })).toBeVisible();
  await page.getByRole("link", { name: "상세보기 →" }).click();
  await expect.poll(() => page.locator('img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
});

test("전체 백업 왕복: 행사 2개·체크리스트 35개와 모든 데이터를 새 기기에 보존", async ({ page, browser }) => {
  const original = fixture();
  original.data.event.push({ ...original.data.event[0], id: "event-2", name: "두 번째 행사", date: new Date("2030-10-10T00:00:00.000Z") });
  const entry = original.data.eventChecklistItem[0];
  original.data.eventChecklistItem = Array.from({ length: 35 }, (_, index) => ({
    ...entry, id: `entry-${index}`, eventId: index < 20 ? "event-1" : "event-2",
    booth: `A-${index}`, label: `항목 ${index}`, checked: index % 2 === 0,
    type: index % 2 === 0 ? "PICKUP" : "PURCHASE", itemId: index % 2 === 0 ? "item-1" : null,
    price: 1000 + index, quantity: index + 1,
  }));
  const json = JSON.parse(JSON.stringify(original));
  async function restore(target: Page, value: unknown) {
    await target.goto("/backup");
    await target.getByLabel("백업 파일").setInputFiles({ name: "full.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(value)) });
    await expect(target.getByText("품목 1개 · 판매 0개 · 행사 2개 · 체크리스트 35개 · 사진 1개", { exact: true })).toBeVisible();
    await target.getByRole("button", { name: "불러오기 (기존 데이터 교체)" }).click();
    await target.getByRole("dialog").getByRole("button", { name: "교체하기", exact: true }).click();
    await expect(target.getByText("백업을 이 기기에 저장했습니다.")).toBeVisible();
  }
  async function download(target: Page) {
    const pending = target.waitForEvent("download");
    await target.getByRole("button", { name: "다운로드", exact: true }).click();
    const stream = await (await pending).createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    await expect(target.getByRole("status").filter({ hasText: "전체 백업 파일을 만들었습니다" })).toContainText("행사 2개 · 체크리스트 35개");
    return JSON.parse(Buffer.concat(chunks).toString());
  }
  await restore(page, original);
  await expect(page.getByText(/행사 2개 · 체크리스트 35개/).first()).toBeVisible();
  const exported = await download(page);
  expect(exported.data).toEqual(json.data);
  expect(exported.images).toEqual(json.images);
  const isolated = await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true });
  try {
    const target = await isolated.newPage();
    await restore(target, exported);
    await target.reload();
    await expect(target.getByText(/행사 2개 · 체크리스트 35개/).first()).toBeVisible();
    const roundTrip = await download(target);
    expect(roundTrip.data).toEqual(json.data);
    expect(roundTrip.images).toEqual(json.images);
    // 빈 배열과 구분하여, 목록 자체가 누락된 파일은 적용하지 않는다.
    for (const table of ["event", "eventChecklistItem"]) {
      const broken = structuredClone(exported);
      delete broken.data[table];
      await target.getByLabel("백업 파일").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(broken)) });
      await expect(target.getByRole("alert").filter({ hasText: `백업에 ${table} 목록이 없습니다.` })).toBeVisible();
      await expect(target.getByRole("button", { name: "불러오기 (기존 데이터 교체)" })).toBeDisabled();
    }
  } finally { await isolated.close(); }
});

test("모바일 예산: 기본·이 달 예산 설정, 구매 전 예산 비교, 수정 반영, 백업 복원", async ({ page, browser }) => {
  await importFixture(page);
  await page.goto("/budget");
  const month = await page.getByLabel("확인할 월").inputValue();
  await page.getByLabel("이 달부터 적용할 기본 월 예산 (만원)").fill("10");
  await page.getByRole("button", { name: "기본 예산 저장", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "기본 예산을 저장" })).toBeVisible();
  await expect(page.getByLabel("월별 예산 현황")).toContainText("70,000원 남음");
  await page.getByText("예산 설정", { exact: true }).click();
  await page.getByLabel("이 달만 사용할 예산 (만원)").fill("8");
  await page.getByRole("button", { name: "이 달 예산 저장", exact: true }).click();
  await expect(page.getByLabel("월별 예산 현황")).toContainText("50,000원 남음");
  await page.goto("/items/new");
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("꼭 사고 싶은 인형");
  await page.locator('input[name="price"]').fill("6");
  await expect(page.getByLabel("구매 후 예산")).toContainText("10,000원 초과");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  await page.goto(`/budget?month=${month}`);
  await expect(page.getByLabel("월별 예산 현황")).toContainText("10,000원 초과");
  await page.goto("/items");
  await page.getByRole("link").filter({ hasText: "꼭 사고 싶은 인형" }).click();
  await page.goto(`${page.url().split("?")[0]}?mode=edit`);
  await expect(page.getByLabel("구매 후 예산")).toContainText("10,000원 초과");
  await page.locator('input[name="price"]').fill("4");
  await expect(page.getByLabel("구매 후 예산")).toContainText("10,000원 남음");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page).not.toHaveURL(/mode=edit/);
  await page.goto("/backup");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "다운로드", exact: true }).click();
  const stream = await (await pending).createReadStream();
  const chunks: Buffer[] = []; for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const exported = JSON.parse(Buffer.concat(chunks).toString());
  expect(exported.schemaVersion).toBe(3);
  expect(exported.data.budgetRule).toHaveLength(1);
  expect(exported.data.monthlyBudget).toHaveLength(1);
  expect(exported.data.item).toHaveLength(2);
  const isolated = await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true });
  try {
    const target = await isolated.newPage();
    await target.goto("/backup");
    await target.getByLabel("백업 파일").setInputFiles({ name: "budget-backup.json", mimeType: "application/json", buffer: Buffer.concat(chunks) });
    await target.getByRole("button", { name: "불러오기 (기존 데이터 교체)" }).click();
    await target.getByRole("dialog").getByRole("button", { name: "교체하기", exact: true }).click();
    await expect(target.getByText("백업을 이 기기에 저장했습니다.")).toBeVisible();
    await target.goto(`/budget?month=${month}`);
    await expect(target.getByLabel("월별 예산 현황")).toContainText("10,000원 남음");
  } finally { await isolated.close(); }
});

test("새 품목 임시저장: 입력·사진 복원, 실패 시 보존, 성공과 새로 작성 시 삭제", async ({ page, context }) => {
  await importFixture(page);
  await page.goto("/items/new");
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("임시저장 테스트 인형");
  await page.getByLabel("메모 (선택)").fill("첫 줄\n아직 작성 중인 내용");
  await page.locator('input[name="price"]').fill("1.2");
  await page.getByRole("button", { name: "+", exact: true }).click();
  await page.getByRole("button", { name: "모름", exact: true }).click();
  await page.getByRole("button", { name: "월만 알 때", exact: true }).click();
  await page.locator('input[name="expectedShipMonth"]').fill("2030-10");
  await page.getByLabel("이후 배송비 계산 필요").check();
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 100; canvas.height = 100;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#ff9900"; ctx.fillRect(0, 0, 100, 100);
    return canvas.toDataURL("image/png");
  });
  await page.getByLabel("사진 선택", { exact: true }).setInputFiles({ name: "draft.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") });
  await page.getByRole("button", { name: "다음: 자르기", exact: true }).click();
  await page.getByRole("button", { name: "적용", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "임시저장 완료" })).toBeVisible();
  await context.setOffline(true);
  await tab(page, "홈").click();
  await page.getByRole("link", { name: "+ 품목 등록", exact: true }).click();
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("임시저장 테스트 인형");
  await page.reload();
  await expect(page.getByLabel("메모 (선택)")).toHaveValue("첫 줄\n아직 작성 중인 내용");
  await expect(page.locator('input[name="purchasedAt"]')).toHaveValue("");
  await expect(page.locator('input[name="expectedShipMonth"]')).toHaveValue("2030-10");
  await expect(page.locator('input[name="quantity"]')).toHaveValue("2");
  await expect(page.getByLabel("이후 배송비 계산 필요")).toBeChecked();
  await expect.poll(() => page.getByAltText("선택한 사진").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel("구매처 링크 (선택)").fill("ftp://example.com");
  await expect(page.getByText("임시저장 완료", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "구매처 링크" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("임시저장 테스트 인형");
  await page.getByLabel("구매처 링크 (선택)").fill("");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  await page.getByRole("link").filter({ hasText: "임시저장 테스트 인형" }).click();
  await expect.poll(() => page.locator('img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.goto("/items/new");
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("");
  await expect(page.getByAltText("선택한 사진")).toHaveCount(0);
  await page.getByLabel("물품 세부사항").fill("지울 임시 내용");
  await expect(page.getByText("임시저장 완료", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "임시저장 지우고 새로 작성" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "지우기", exact: true }).click();
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("");
  await page.reload();
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("");
});

test("목록 수령 확인: 상세 이동·외부 폼 제출 없이 저장, 실패 후 재시도와 재시작", async ({ page, context }) => {
  await importFixture(page);
  await context.setOffline(true);
  await page.goto("/items?pending=1");
  const receipt = page.getByRole("button", { name: "원래 품목 수령 확인", exact: true });
  await expect(receipt).toBeVisible();
  expect(await receipt.evaluate(button => button.closest("a") === null)).toBe(true);
  await page.getByRole("button", { name: "배송비 나누기", exact: true }).click();
  await expect(receipt).toHaveCount(0);
  await page.getByRole("button", { name: "취소", exact: true }).click();
  await expect(receipt).toBeVisible();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: Parameters<typeof original>) {
      if (args[1] === "readwrite") {
        IDBDatabase.prototype.transaction = original;
        throw new DOMException("테스트 저장 실패", "QuotaExceededError");
      }
      return original.apply(this, args);
    };
  });
  await receipt.click();
  await expect(page.getByRole("alert").filter({ hasText: "테스트 저장 실패" })).toBeVisible();
  await expect(receipt).toBeEnabled();
  await expect(page).toHaveURL(/\/items\?pending=1$/);
  await receipt.click();
  await expect(receipt).toHaveCount(0);
  await expect(page).toHaveURL(/\/items\?pending=1$/);
  await expect(page.getByText("배송 완료 (발송일 2030년 10월)", { exact: true })).toBeVisible();
  await expect(page.locator("li").getByText("배송비 미정", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("배송 완료 (발송일 2030년 10월)", { exact: true })).toBeVisible();
  await expect(receipt).toHaveCount(0);
  await page.getByRole("link").filter({ hasText: "원래 품목" }).click();
  await expect(page).toHaveURL(/\/items\/item-1/);
  await expect.poll(() => page.locator('img').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
});

test("같은 물품 추가 구매: 정보·사진 이어받기, 구매 건 비교, 목록 묶음과 묶음 해제", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await importFixture(page);
  await page.goto("/items/item-1?from=%2Fitems");
  await page.getByRole("link", { name: "+ 같은 물품 추가 구매" }).click();
  await expect(page.getByRole("heading", { name: "같은 물품 추가 구매" })).toBeVisible();
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("원래 품목");
  await page.locator('input[name="price"]').fill("0.8");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("현재 보고 있는 구매")).toBeVisible();
  await expect(page.getByText(/구매 2건 · 총 수량 4 · 평균 단가 9,500원 \(8,000원~10,000원\)/)).toBeVisible();
  await expect.poll(() => page.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  await page.goto("/items");
  await expect(page.getByText("같은 물품 2건")).toHaveCount(2);

  await page.goto("/items/item-1?from=%2Fitems");
  await page.getByRole("button", { name: "이 구매 건을 묶음에서 빼기" }).click();
  await page.getByRole("dialog").getByRole("button").last().click();
  await expect(page.getByText("다른 곳에서 같은 물품을 또 샀다면")).toBeVisible();
  await page.getByText("이미 등록한 품목과 같은 물품으로 연결").click();
  await page.getByRole("button", { name: "연결", exact: true }).click();
  await expect(page.getByText(/구매 2건 · 총 수량 4/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("하단 탭바: 탭 이동·현재 탭 표시·더보기 메뉴·하위 화면의 탭 유지", async ({ page }) => {
  await importFixture(page);
  await page.goto("/");
  await expect(tab(page, "홈")).toHaveAttribute("aria-current", "page");
  await tab(page, "품목").click();
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  await page.getByRole("link").filter({ hasText: "원래 품목" }).click();
  await expect(tab(page, "품목")).toHaveAttribute("aria-current", "page");
  await tab(page, "발송").click();
  await expect(page.getByRole("heading", { name: "발송 예정" })).toBeVisible();
  await tab(page, "더보기").click();
  for (const label of ["행사 체크리스트", "구매 내역", "판매 내역", "월별 예산", "장르/캐릭터 관리", "발송 그룹", "백업 및 기기 저장"]) {
    await expect(page.getByRole("link").filter({ hasText: label })).toBeVisible();
  }
  // 행사는 더보기 안의 하위 화면이라 뒤로가기로 더보기에 돌아간다.
  await page.getByRole("link").filter({ hasText: "행사 체크리스트" }).click();
  await expect(tab(page, "더보기")).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(page.getByRole("heading", { name: "더보기" })).toBeVisible();
  await tab(page, "통계").click();
  await expect(tab(page, "통계")).toHaveAttribute("aria-current", "page");
  const box = await page.getByRole("navigation", { name: "주 메뉴" }).boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
});

test("홈: 예산 카드, 이번 달 아래 누적 요약, 발송 예정·최근 구매 사진 카드", async ({ page }) => {
  await importFixture(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "전체 누적" })).toContainText("30,000원");
  await expect(page.getByRole("link", { name: "발송 일정 보기 →" })).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" }).first()).toContainText("2030년 10월");
  // 확인할 것 칩과 누적의 통계 바로가기는 없앴고, 누적은 보유 중인 품목 아래·발송 예정 위에 둔다.
  await expect(page.getByRole("region", { name: "확인할 것" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "통계 자세히 보기 →" })).toHaveCount(0);
  const top = async (locator: Locator) => (await locator.boundingBox())!.y;
  const thisMonth = await top(page.getByRole("region", { name: "이번 달 금액" }));
  const holdings = await top(page.getByRole("region", { name: "보유 중인 품목" }));
  const cumulative = await top(page.getByRole("region", { name: "전체 누적" }));
  const upcoming = await top(page.getByRole("heading", { name: "발송 예정" }));
  expect(thisMonth).toBeLessThan(holdings);
  expect(holdings).toBeLessThan(cumulative);
  expect(cumulative).toBeLessThan(upcoming);
  await expect(page.getByRole("region", { name: "이번 달 금액" }).getByRole("link", { name: "통계 보기" })).toBeVisible();
  // 장르별 보기는 홈이 아니라 품목 탭의 장르 필터로 옮겼다.
  await expect(page.getByRole("navigation", { name: "장르별 보기" })).toHaveCount(0);
});

test("품목 검색·상태 필터: 즉시 거르기, 주소 유지, 상세에서 돌아오기, 이전 링크 호환", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/new");
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("두번째 키링");
  await page.locator('input[name="price"]').fill("1");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("2개 품목")).toBeVisible();
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("두번째 키 링");
  await expect(page.getByText("1개 품목")).toBeVisible();
  await expect(search).toBeFocused();
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^현물 \\d") }).click();
  await expect(page).toHaveURL(/\/items\?q=.+&status=physical$/);
  await page.getByRole("link").filter({ hasText: "두번째 키링" }).click();
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(search).toHaveValue("두번째 키 링");
  await expect(page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^현물 \\d") })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^발송 대기 \\d") }).click();
  await expect(page.getByText("조건에 맞는 품목이 없습니다.")).toBeVisible();
  await page.goto("/items?pending=1");
  await expect(page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: new RegExp("^배송비 미정 \\d") })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("1개 품목")).toBeVisible();
});

test("품목 상세: 제목·상태 요약, 판매 입력 접기, 삭제는 맨 아래", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/item-1?from=%2Fitems");
  await expect(page.getByRole("heading", { name: "원래 품목", level: 1 })).toBeVisible();
  await expect(page.getByText("발송예정 2030년 10월")).toBeVisible();
  await expect(page.getByText("이후 계산 필요")).toBeVisible();
  await expect(page.getByText("30,000원", { exact: true })).toBeVisible();
  const saleAmount = page.locator('input[name="saleAmount"]');
  await expect(saleAmount).toBeHidden();
  await page.getByText("+ 판매 기록 추가").click();
  await saleAmount.fill("1.2");
  await page.getByRole("button", { name: "판매 등록", exact: true }).click();
  await expect(page.getByText(/1개 · 12,000원/)).toBeVisible();
  await expect(page.getByText(/손익 \+2,000원/).first()).toBeVisible();
  const order = await page.evaluate(() => {
    const top = (text: string) => [...document.querySelectorAll("button, h2")].find(el => el.textContent?.trim() === text)!.getBoundingClientRect().top;
    return { sales: top("판매 관리"), same: top("같은 물품 구매 기록"), remove: top("이 품목 삭제") };
  });
  expect(order.sales).toBeLessThan(order.same);
  expect(order.same).toBeLessThan(order.remove);
  // 맨 아래 삭제 버튼이 하단 탭바에 가리지 않아야 한다.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.getByRole("button", { name: "이 품목 삭제" }).evaluate((button) => {
    const rect = button.getBoundingClientRect();
    return document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) === button;
  })).toBe(true);
  await page.goto("/items/item-1?from=%2Fitems&mode=edit");
  await expect(page.getByRole("heading", { name: "품목 수정" })).toBeVisible();
  await expect(page.getByRole("button", { name: "이 품목 삭제" })).toBeVisible();
  await expect(page.getByText("판매 관리")).toHaveCount(0);
});

test("입력 폼: 만원 입력의 원 환산 표시, 구역 제목, 저장 전 합계", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/new");
  for (const title of ["물품", "구매", "배송", "메모"]) await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await page.locator('input[name="price"]').fill("1.5");
  await expect(page.getByText("= 15,000원", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "+", exact: true }).click();
  await page.locator('input[name="shippingFee"]').fill("0.3");
  await expect(page.getByText("= 3,000원", { exact: true })).toBeVisible();
  await expect(page.getByText("합계 15,000원 × 2 + 배송비 3,000원 = 33,000원")).toBeVisible();
  await page.goto("/items/item-1");
  await page.getByText("+ 판매 기록 추가").click();
  await page.locator('input[name="saleAmount"]').fill("2");
  await expect(page.getByText("= 20,000원", { exact: true })).toBeVisible();
});

test.describe("한국 시간 새벽", () => {
  test.use({ timezoneId: "Asia/Seoul" });
  test("판매일 기본값은 현지 날짜, 판매 금액은 1원 단위까지 입력", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-21T00:30:00+09:00"));
    await importFixture(page);
    await page.goto("/items/item-1");
    await page.getByText("+ 판매 기록 추가").click();
    await expect(page.locator('input[name="saleDate"]')).toHaveValue("2026-11-21");
    await page.locator('input[name="saleAmount"]').fill("0.1234");
    await page.getByRole("button", { name: "판매 등록", exact: true }).click();
    await expect(page.getByText("2026. 11. 21. · 1개 · 1,234원")).toBeVisible();
    await page.goto("/items/item-1");
    await page.getByRole("link", { name: "+ 같은 물품 추가 구매" }).click();
    await page.locator('input[name="price"]').fill("1");
    await page.getByLabel("현물로 보유 중").check();
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await expect(page.getByText("현재 보고 있는 구매")).toBeVisible();
    const newId = new URL(page.url()).pathname.split("/").pop();
    await page.goto(`/items/bulk-sale?itemIds=item-1&itemIds=${newId}`);
    await expect(page.locator('input[name="saleDate"]')).toHaveValue("2026-11-21");
  });
});

test("사진 저장: 큰 사진은 긴 변 1600px 이하 JPEG로 줄여서 저장", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/item-1?mode=edit");
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 4000; canvas.height = 3000;
    const ctx = canvas.getContext("2d")!;
    for (let i = 0; i < 400; i++) { ctx.fillStyle = `hsl(${i}, 70%, 50%)`; ctx.fillRect((i * 97) % 4000, (i * 53) % 3000, 200, 200); }
    return canvas.toDataURL("image/png");
  });
  await page.getByLabel("사진 선택", { exact: true }).setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") });
  await page.getByRole("button", { name: "다음: 자르기", exact: true }).click();
  await page.getByRole("button", { name: "적용", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "원래 품목", level: 1 })).toBeVisible();
  const size = await page.locator("img").first().evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const blob = await (await fetch(img.src)).blob();
    return { width: img.naturalWidth, height: img.naturalHeight, type: blob.type, bytes: blob.size };
  });
  expect(Math.max(size.width, size.height)).toBe(1600);
  expect(size.type).toBe("image/jpeg");
  expect(size.bytes).toBeLessThan(1_000_000);
});

test("백업 알림: 백업 전에는 홈에 표시, 다운로드하면 사라지고 백업 화면에 마지막 백업 표시", async ({ page }) => {
  await importFixture(page);
  await page.goto("/");
  const reminder = page.getByRole("status").filter({ hasText: "아직 백업한 적이 없어요" });
  await expect(reminder).toBeVisible();
  await reminder.click();
  await expect(page.getByRole("list", { name: "백업 상태" })).toContainText("마지막 백업: 아직 없음");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "다운로드", exact: true }).click();
  await downloading;
  await expect(page.getByRole("list", { name: "백업 상태" })).toContainText("(오늘) · 이후 변경 없음");
  await tab(page, "홈").click();
  await expect(page.getByRole("heading", { name: "홈", exact: true })).toBeVisible();
  await expect(page.getByText("아직 백업한 적이 없어요")).toHaveCount(0);
});

test("행사 체크리스트: 수령 체크 시 품목 수령 확인, 현장 구매 항목을 품목으로 등록·연결", async ({ page }) => {
  await importFixture(page);
  await page.goto("/events/event-1");
  await page.getByRole("button", { name: "완료 체크" }).click();
  await expect(page.getByRole("dialog")).toContainText("수령 확인할까요?");
  await page.getByRole("dialog").getByRole("button", { name: "수령 확인", exact: true }).click();
  await expect(page.getByRole("button", { name: "완료 체크" })).toHaveText("☑");
  await page.goto("/items/item-1");
  await expect(page.getByText("배송 완료 (발송일 2030년 10월)")).toBeVisible();

  await page.goto("/events/event-1");
  await page.getByPlaceholder("부스 (예: A-12)").fill("B-07");
  await page.locator('select[name="type"]').selectOption("PURCHASE");
  await page.getByPlaceholder("품목 이름 (품목을 연결하지 않을 때만 직접 입력)").fill("현장 한정 엽서");
  await page.locator('input[name="price"]').fill("0.5");
  await page.getByRole("button", { name: "체크리스트에 추가" }).click();
  await page.getByRole("link", { name: "품목으로 등록 →" }).click();
  await expect(page.getByLabel("물품 세부사항")).toHaveValue("현장 한정 엽서");
  await expect(page.locator('input[name="price"]')).toHaveValue("0.5");
  await expect(page.getByLabel("현물로 보유 중")).toBeChecked();
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "테스트 행사" })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "장르 · 캐릭터 · 현장 한정 엽서" })).toBeVisible();
  await expect(page.getByRole("link", { name: "품목으로 등록 →" })).toHaveCount(0);
});

test("판매 기록 수정: 수량·금액·날짜를 고치고 잔여 수량과 손익에 반영", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/item-1?from=%2Fitems");
  await page.getByText("+ 판매 기록 추가").click();
  await page.locator('input[name="saleAmount"]').fill("1.5");
  await page.locator('input[name="saleDate"]').fill("2026-11-01");
  await page.getByRole("button", { name: "판매 등록", exact: true }).click();
  await page.getByRole("button", { name: "2026. 11. 1. · 1개 · 15,000원 수정" }).click();
  const form = page.getByRole("form", { name: "판매 기록 수정" });
  await expect(form.getByText("판매 수량 (최대 3개)")).toBeVisible();
  await form.locator('input[name="quantitySold"]').fill("2");
  await form.locator('input[name="saleAmount"]').fill("2.6");
  await form.locator('input[name="saleDate"]').fill("2026-11-05");
  await form.getByRole("button", { name: "수정 저장" }).click();
  await expect(page.getByText("2026. 11. 5. · 2개 · 26,000원")).toBeVisible();
  await expect(page.getByText("잔여 1개")).toBeVisible();
  await expect(page.getByText(/손익 \+6,000원/).first()).toBeVisible();
});

test("품목 사진 그리드: 보기 전환, 상태 칩, 배송비, 한 줄에 세 칸, 상세에서 돌아와도 그리드 유지, 선택 모드는 목록", async ({ page }) => {
  await importFixture(page, db => {
    for (const [detail, shippingFee] of [["배송비 품목", 3000], ["무료배송 품목", 0]] as const) {
      db.item.create({ data: { genre: "장르", character: "캐릭터", itemType: "인형", detail, quantity: 1, price: 5000, shippingFee, purchasedAt: new Date() } });
    }
  });
  await page.goto("/items");
  await page.getByRole("button", { name: "사진 그리드 보기" }).click();
  await expect(page).toHaveURL(/\/items\?view=grid$/);
  const card = page.getByRole("link").filter({ hasText: "원래 품목" });
  await expect(card).toContainText("2030년 10월");
  await expect(card).toContainText("30,000원");
  await expect(card).toContainText("배송비 미정");
  await expect(page.getByRole("link").filter({ hasText: "배송비 품목" })).toContainText("배송비 3,000원");
  await expect(page.getByRole("link").filter({ hasText: "무료배송 품목" })).not.toContainText("배송비");
  const tops = await Promise.all(["원래 품목", "배송비 품목", "무료배송 품목"].map(async name => (await page.getByRole("link").filter({ hasText: name }).boundingBox())!.y));
  expect(new Set(tops.map(Math.round)).size).toBe(1);
  await card.click();
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(page.getByRole("button", { name: "사진 그리드 보기" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "묶음 판매", exact: true }).click();
  await expect(page.locator('input[name="itemIds"]')).toHaveCount(3);
});

test("품목 탭 장르·캐릭터 필터: 장르만 고르면 전체 캐릭터, 캐릭터로 좁히기, 예전 장르 주소 호환, 다 팔린 품목은 사진 삭제 후 숨김", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/new");
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "+ 직접 입력" }).nth(1).click();
  await page.getByPlaceholder("캐릭터 직접 입력").fill("다른 캐릭터");
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("다른 캐릭터 인형");
  await page.locator('input[name="price"]').fill("1");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  // 저장이 끝나 목록으로 이동한 뒤에 다른 화면을 연다(그 전에 이동하면 저장과 경쟁한다).
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  const genreSelect = page.getByLabel("장르 필터"), characterSelect = page.getByLabel("캐릭터 필터");
  await expect(characterSelect).toBeDisabled();
  await genreSelect.selectOption("장르");
  await expect(page).toHaveURL(/genre=/);
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "다른 캐릭터 인형" })).toBeVisible();
  await expect(characterSelect.locator("option")).toHaveText(["캐릭터 전체", "다른 캐릭터 (1)", "캐릭터 (1)"]);
  await characterSelect.selectOption("다른 캐릭터");
  await expect(page).toHaveURL(/character=/);
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toHaveCount(0);
  // 상세에서 돌아오면 같은 필터 그대로.
  await page.getByRole("link").filter({ hasText: "다른 캐릭터 인형" }).click();
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(characterSelect).toHaveValue("다른 캐릭터");
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toHaveCount(0);
  // 예전 장르·캐릭터 화면 주소는 품목 탭 필터로 열린다.
  await page.goto(`/browse/${encodeURIComponent("장르")}/${encodeURIComponent("캐릭터")}`);
  await expect(page).toHaveURL(/\/items\?genre=.+&character=/);
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "다른 캐릭터 인형" })).toHaveCount(0);
  await page.goto(`/browse/${encodeURIComponent("장르")}`);
  await expect(genreSelect).toHaveValue("장르");
  await expect(characterSelect).toHaveValue("");

  await page.goto("/items/item-1");
  await expect(page.locator("img").first()).toBeVisible();
  await page.getByText("+ 판매 기록 추가").click();
  await page.locator('input[name="quantitySold"]').fill("3");
  await page.locator('input[name="saleAmount"]').fill("4");
  await page.getByRole("button", { name: "판매 등록", exact: true }).click();
  await expect(page.getByText("모두 판매되었습니다.")).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  await page.goto("/items?genre=%EC%9E%A5%EB%A5%B4");
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toHaveCount(0);
  await page.goto("/items");
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toHaveCount(0);
});

test("같은 물품 구매 순서 번호와, 판매자 정보 없이도 같은 날·같은 발송일이면 발송 그룹으로 묶기", async ({ page }) => {
  await importFixture(page);
  async function register(detail: string) {
    await page.goto("/items/new");
    await page.getByRole("button", { name: "장르", exact: true }).click();
    await page.getByRole("button", { name: "캐릭터", exact: true }).click();
    await page.getByRole("button", { name: "인형", exact: true }).click();
    await page.getByLabel("물품 세부사항").fill(detail);
    await page.locator('input[name="price"]').fill("1");
    await page.locator('input[name="purchasedAt"]').fill("2026-11-01");
    await page.locator('input[name="expectedShipDate"]').fill("2030-12-10");
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  }
  await register("같이 오는 스탠드");
  await register("같이 오는 키링");
  await page.getByRole("link").filter({ hasText: "같이 오는 키링" }).click();
  await expect(page.getByRole("link", { name: /^2030\. 12\. 10\. 발송 →$/ })).toBeVisible();
  // 구매일이 달라도 발송일이 같으면(통합 배송) 같은 그룹에 들어간다.
  await page.goto("/items/new");
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("나중에 산 엽서");
  await page.locator('input[name="price"]').fill("1");
  await page.locator('input[name="purchasedAt"]').fill("2026-11-15");
  await page.locator('input[name="expectedShipDate"]').fill("2030-12-10");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await page.getByRole("link").filter({ hasText: "나중에 산 엽서" }).click();
  await expect(page.getByRole("link", { name: /^2030\. 12\. 10\. 발송 →$/ })).toBeVisible();
  // 자동으로 안 묶인 품목은 상세에서 직접 그룹을 고른다.
  await page.goto("/items/item-1");
  await page.getByRole("button", { name: "바꾸기" }).click();
  await page.getByLabel("발송 그룹 선택").selectOption({ label: "2030. 12. 10. 발송 (3개)" });
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("link", { name: /^2030\. 12\. 10\. 발송 →$/ })).toBeVisible();

  await page.goto("/items/item-1?from=%2Fitems");
  await page.getByRole("link", { name: "+ 같은 물품 추가 구매" }).click();
  await page.locator('input[name="price"]').fill("0.8");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("1번째 구매", { exact: true })).toBeVisible();
  await expect(page.getByText("2번째 구매", { exact: true })).toBeVisible();
});

test("보기 방식 기억: 품목 탭에서 사진 그리드로 바꾸면 장르로 좁혀 열 때도 그리드, 예산 초과 비율 표시", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items");
  await page.getByRole("button", { name: "사진 그리드 보기" }).click();
  await page.goto(`/browse/${encodeURIComponent("장르")}`);
  await expect(page).toHaveURL(/genre=/);
  await expect(page.getByRole("button", { name: "사진 그리드 보기" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "목록 보기" }).click();
  await page.goto("/items");
  await expect(page.getByRole("button", { name: "목록 보기" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/budget");
  await page.getByLabel("이 달만 사용할 예산 (만원)").fill("2.5");
  await page.getByRole("button", { name: "이 달 예산 저장", exact: true }).click();
  await expect(page.getByLabel("월별 예산 현황")).toContainText("5,000원 초과");
  await expect(page.getByLabel("월별 예산 현황")).toContainText("120% · 20% 초과");
});

test("사진: 카메라로 찍기 버튼, 회전 후 자르기는 사진 밖 빈 모서리를 포함하지 않음", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/item-1?mode=edit");
  await expect(page.getByLabel("사진 찍기")).toHaveAttribute("capture", "environment");
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 400; canvas.height = 300;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#ff9900"; ctx.fillRect(0, 0, 400, 300);
    return canvas.toDataURL("image/png");
  });
  await page.getByLabel("사진 선택", { exact: true }).setInputFiles({ name: "orange.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") });
  await page.locator('input[type="range"]').fill("30");
  await expect(page.getByText("사진 밖 빈 모서리는 잘려요")).toBeVisible();
  await page.getByRole("button", { name: "다음: 자르기", exact: true }).click();
  await page.getByRole("button", { name: "적용", exact: true }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "원래 품목", level: 1 })).toBeVisible();
  const result = await page.locator("img").first().evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = document.createElement("canvas"); canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d")!; ctx.drawImage(img, 0, 0);
    const corners = [[1, 1], [img.naturalWidth - 2, 1], [1, img.naturalHeight - 2], [img.naturalWidth - 2, img.naturalHeight - 2]]
      .map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3)));
    return { width: img.naturalWidth, height: img.naturalHeight, corners };
  });
  // 400x300을 30도 돌리면 안쪽 직사각형은 약 300x173, 자르기 기본값 90%면 약 270x156.
  expect(Math.abs(result.width / result.height - 300 / 173.2)).toBeLessThan(0.05);
  for (const [r, g, b] of result.corners) {
    expect(r).toBeGreaterThan(200); expect(g).toBeGreaterThan(110); expect(b).toBeLessThan(80);
  }
});

test("사진 그리드에서 품목을 보고 뒤로 오면 누르기 전 위치 그대로 보인다", async ({ page }) => {
  const backup = fixture();
  const db = createRepository(() => backup.data, true);
  for (let i = 1; i <= 24; i++) {
    db.item.create({ data: { id: `photo-${i}`, genre: "장르", character: "캐릭터", itemType: "인형", detail: `사진 품목 ${String(i).padStart(2, "0")}`, quantity: 1, price: 1000, isPhysical: true, imageUrl: "local-image:photo-1" } });
  }
  await page.goto("/backup");
  await page.getByLabel("백업 파일").setInputFiles({ name: "grid.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole("button", { name: "불러오기 (기존 데이터 교체)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "교체하기", exact: true }).click();
  await expect(page.getByText("백업을 이 기기에 저장했습니다.")).toBeVisible();
  // 휴대폰처럼 사진을 늦게 읽는 상황을 재현한다: 사진 저장소 읽기 완료를 잠시 늦춘다.
  await page.addInitScript(() => {
    const original = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: Parameters<typeof original>) {
      const tx = original.apply(this, args);
      if (args[0] === "images" && (args[1] ?? "readonly") === "readonly") {
        Object.defineProperty(tx, "oncomplete", {
          set(handler: (event: Event) => void) { tx.addEventListener("complete", (event) => setTimeout(() => handler(event), 1200)); },
        });
      }
      return tx;
    };
  });
  await page.goto("/items?view=grid");
  const target = page.getByRole("link").filter({ hasText: "사진 품목 14" });
  await page.waitForTimeout(2000);
  await target.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 37));
  await page.waitForTimeout(300);
  const before = await target.evaluate((el) => el.getBoundingClientRect().top);
  await target.click();
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(target).toBeVisible();
  await page.waitForTimeout(2500);
  const after = await target.evaluate((el) => el.getBoundingClientRect().top);
  expect(Math.abs(after - before)).toBeLessThan(4);
});

test("보유 계획: 판매 예정 입력, 상세에서 바로 변경, 목록에서 한꺼번에 지정, 홈 요약, 사용함은 총액 제외", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/new");
  await page.getByRole("button", { name: "장르", exact: true }).click();
  await page.getByRole("button", { name: "캐릭터", exact: true }).click();
  await page.getByRole("button", { name: "인형", exact: true }).click();
  await page.getByLabel("물품 세부사항").fill("팔 예정인 인형");
  await page.locator('input[name="price"]').fill("1");
  await page.getByLabel("현물로 보유 중").check();
  await page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "판매 예정" }).click();
  await expect(page.locator('input[name="expectedSalePrice"]')).toHaveCount(0);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("heading", { name: "전체 품목", exact: true })).toBeVisible();
  const card = page.getByRole("link").filter({ hasText: "팔 예정인 인형" });
  await expect(card).toContainText("판매 예정");
  await card.click();
  await expect(page.getByText("예상 판매가")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "판매 예정" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  const summary = page.getByRole("region", { name: "보유 중인 품목" });
  await expect(summary).toContainText("판매 예정 1개");
  await expect(summary).toContainText("10,000원");
  await expect(summary).not.toContainText("예상");
  await expect(summary).toContainText("미정 1개");

  await page.goto("/items");
  await page.getByRole("button", { name: "보유 계획 지정" }).click();
  await page.locator('input[name="itemIds"][value="item-1"]').check();
  await page.locator('select[name="holdPlan"]').selectOption("keep");
  await page.getByRole("button", { name: "지정", exact: true }).click();
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toContainText("소장");
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: /^소장 \d/ }).click();
  await expect(page.getByText("1개 품목")).toBeVisible();

  await page.goto("/items/item-1");
  await page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "미정" }).click();
  await expect(page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "미정" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await expect(page.getByRole("region", { name: "보유 중인 품목" })).toContainText("미정 1개");

  // 써서 되팔 수 없는 품목은 사용함으로 두고, 보유 총액에서는 빼고 따로 보여준다.
  await page.goto("/items/item-1");
  await page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "사용함" }).click();
  await expect(page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "사용함" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/items");
  await expect(page.getByRole("link").filter({ hasText: "원래 품목" })).toContainText("사용함");
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: /^사용함 \d/ }).click();
  await expect(page.getByText("1개 품목")).toBeVisible();
  await page.goto("/");
  const held = page.getByRole("region", { name: "보유 중인 품목" });
  await expect(held).toContainText("보유 중인 품목10,000원");
  await expect(held).toContainText("사용함 1개 · 총액 제외");
  await expect(held).toContainText("30,000원");
  await expect(held).not.toContainText("미정 1개");
});

test("캐릭터가 많아도 고른 캐릭터로 좁혀지고, 상세에서 돌아와도 유지", async ({ page }) => {
  const backup = fixture();
  const db = createRepository(() => backup.data, true);
  const genreId = backup.data.genre[0].id;
  for (let i = 1; i <= 10; i++) {
    const name = `긴이름캐릭터${String(i).padStart(2, "0")}`;
    db.character.create({ data: { name, genreId } });
    db.item.create({ data: { id: `char-${i}`, genre: "장르", character: name, itemType: "인형", detail: `${name} 인형`, quantity: 1, price: 1000, isPhysical: true } });
  }
  await page.goto("/backup");
  await page.getByLabel("백업 파일").setInputFiles({ name: "chars.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole("button", { name: "불러오기 (기존 데이터 교체)" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "교체하기", exact: true }).click();
  await expect(page.getByText("백업을 이 기기에 저장했습니다.")).toBeVisible();

  await page.goto("/items");
  await page.getByLabel("장르 필터").selectOption("장르");
  await page.getByLabel("캐릭터 필터").selectOption("긴이름캐릭터09");
  await expect(page).toHaveURL(/character=/);
  await expect(page.getByRole("link").filter({ hasText: "긴이름캐릭터09 인형" })).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "긴이름캐릭터01 인형" })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "개 품목" })).toHaveText("1개 품목");

  await page.getByRole("link").filter({ hasText: "긴이름캐릭터09 인형" }).click();
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(page.getByLabel("캐릭터 필터")).toHaveValue("긴이름캐릭터09");
  // 장르를 바꾸면 캐릭터 선택은 풀린다.
  await page.getByLabel("장르 필터").selectOption("");
  await expect(page.getByLabel("캐릭터 필터")).toHaveValue("");
  await expect(page.getByLabel("캐릭터 필터")).toBeDisabled();
});

test("통계·발송 예정·예산의 달 이동은 화면을 다시 열지 않아 보던 위치가 그대로", async ({ page }) => {
  await importFixture(page);
  await page.goto("/stats");
  const heading = page.getByRole("heading", { name: "월별 구매/판매 내역" });
  await heading.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 40));
  await page.waitForTimeout(200);
  const before = await heading.evaluate((el) => el.getBoundingClientRect().top);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "← 이전달" }).click();
  await expect(page).toHaveURL(/\/stats\?month=/);
  await page.waitForTimeout(300);
  expect(Math.abs((await heading.evaluate((el) => el.getBoundingClientRect().top)) - before)).toBeLessThan(2);
  await page.getByRole("button", { name: "다음달 →" }).click();
  await page.waitForTimeout(300);
  expect(Math.abs((await heading.evaluate((el) => el.getBoundingClientRect().top)) - before)).toBeLessThan(2);

  await page.goto("/shipments");
  await page.evaluate(() => window.scrollTo(0, 120));
  const next = page.getByRole("button", { name: "다음달 →" });
  const nextTop = await next.evaluate((el) => el.getBoundingClientRect().top);
  await next.click();
  await expect(page).toHaveURL(/month=/);
  await page.waitForTimeout(300);
  expect(Math.abs((await next.evaluate((el) => el.getBoundingClientRect().top)) - nextTop)).toBeLessThan(2);
  await page.getByRole("button", { name: "목록", exact: true }).click();
  await expect(page).toHaveURL(/view=list/);
  await page.getByRole("button", { name: "달력", exact: true }).click();
  await expect(page.getByRole("button", { name: "다음달 →" })).toBeVisible();

  await page.goto("/budget");
  await page.getByLabel("확인할 월").fill("2026-01");
  await expect(page).toHaveURL(/month=2026-01/);
  await expect(page.getByLabel("월별 예산 현황")).toContainText("1월 예산");
});

test("발송 달력: 지난 달은 아직 수령하지 않은 품목이 남은 달까지만 이전달로 볼 수 있다", async ({ page }) => {
  await importFixture(page);
  await page.goto("/shipments");
  await expect(page.getByRole("button", { name: "← 이전달" })).toBeDisabled();

  const now = new Date();
  const twoMonthsAgo = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 2, 15));
  const label = (offset: number) => { const d = new Date(now.getFullYear(), now.getMonth() + offset, 1); return `${d.getFullYear()}년 ${d.getMonth() + 1}월`; };
  await importFixture(page, (db) => {
    db.item.create({ data: { id: "late-item", genre: "장르", character: "늦은캐릭터", itemType: "인형", detail: "늦게 오는 품목", quantity: 1, price: 10000, purchasedAt: new Date(), expectedShipDate: twoMonthsAgo, shipDateApprox: false } });
  });
  await page.goto("/shipments");
  const prev = page.getByRole("button", { name: "← 이전달" });
  await prev.click();
  await expect(page.getByText(label(-1), { exact: true })).toBeVisible();
  await prev.click();
  await expect(page.getByText(label(-2), { exact: true })).toBeVisible();
  await expect(page.getByText("늦은캐릭터")).toBeVisible();
  await expect(prev).toBeDisabled();
  // 주소로 더 이전 달을 열어도 이번 달로 돌아온다.
  const tooOld = new Date(now.getFullYear(), now.getMonth() - 3, 1);
  await page.goto(`/shipments?view=calendar&month=${tooOld.getFullYear()}-${String(tooOld.getMonth() + 1).padStart(2, "0")}`);
  await expect(page.getByText(label(0), { exact: true })).toBeVisible();
});

test("발송 달력: 좌우로 밀어 달을 넘기고, 세로로 움직이거나 막힌 쪽으로 밀면 그대로", async ({ page }) => {
  await importFixture(page);
  await page.goto("/shipments");
  const now = new Date();
  const label = (offset: number) => { const d = new Date(now.getFullYear(), now.getMonth() + offset, 1); return `${d.getFullYear()}년 ${d.getMonth() + 1}월`; };
  const calendar = page.getByRole("group", { name: /달력$/ });
  const swipe = (dx: number, dy = 0) => swipeOn(calendar, dx, dy);
  await expect(page.getByText(label(0), { exact: true })).toBeVisible();
  await swipe(-150);
  await expect(page.getByText(label(1), { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/month=/);
  await swipe(-150);
  await expect(page.getByText(label(2), { exact: true })).toBeVisible();
  await swipe(150);
  await expect(page.getByText(label(1), { exact: true })).toBeVisible();
  // 짧게 밀거나 세로로 움직인 건 넘기지 않는다.
  await swipe(-30);
  await swipe(-80, 200);
  await expect(page.getByText(label(1), { exact: true })).toBeVisible();
  await swipe(150);
  await expect(page.getByText(label(0), { exact: true })).toBeVisible();
  // 지난 달에 미수령 품목이 없으면 이전달 쪽으로 밀어도 넘어가지 않는다.
  await swipe(150);
  await expect(page.getByText(label(0), { exact: true })).toBeVisible();
});

test("숫자 입력칸은 아이폰에서도 숫자 키패드가 뜨도록 금액은 소수점, 수량은 정수 키패드", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/new");
  await expect(page.locator('input[name="price"]')).toHaveAttribute("inputmode", "decimal");
  await expect(page.locator('input[name="quantity"]')).toHaveAttribute("inputmode", "numeric");
});

test("통계 월별 내역과 예산 카드도 좌우로 밀어 달을 넘긴다", async ({ page }) => {
  await importFixture(page);
  const now = new Date();
  const at = (offset: number) => new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const label = (offset: number) => `${at(offset).getFullYear()}년 ${at(offset).getMonth() + 1}월`;
  const param = (offset: number) => `${at(offset).getFullYear()}-${String(at(offset).getMonth() + 1).padStart(2, "0")}`;

  await page.goto("/stats");
  const monthly = page.getByRole("group", { name: /내역$/ });
  await expect(monthly).toHaveAccessibleName(`${label(0)} 내역`);
  // 이번 달보다 뒤는 볼 수 없으니 다음달 쪽으로 밀어도 그대로다.
  await swipeOn(monthly, -150);
  await expect(monthly).toHaveAccessibleName(`${label(0)} 내역`);
  await swipeOn(monthly, 150);
  await expect(monthly).toHaveAccessibleName(`${label(-1)} 내역`);
  await expect(page).toHaveURL(new RegExp(`month=${param(-1)}`));
  await swipeOn(monthly, -150);
  await expect(monthly).toHaveAccessibleName(`${label(0)} 내역`);

  await page.goto("/budget");
  const strip = page.getByRole("group", { name: /예산 카드$/ });
  await swipeOn(strip, -150);
  await expect(page.getByLabel("확인할 월")).toHaveValue(param(1));
  await expect(page.getByLabel("월별 예산 현황")).toContainText(`${at(1).getMonth() + 1}월 예산`);
  // 넘어가는 도중에 다시 밀어도 앞의 넘김을 끝내고 이어서 넘어간다.
  await swipeOn(strip, 150);
  await swipeOn(strip, 150);
  await expect(page.getByLabel("확인할 월")).toHaveValue(param(-1));
});

test("보고 있는 탭을 다시 누르면 필터는 그대로 두고 맨 위로, 하위 화면에서는 탭 첫 화면으로", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items?status=waiting");
  await expect(page.getByText("원래 품목").first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => { document.body.style.minHeight = "3000px"; window.scrollTo(0, 800); return window.scrollY; })).toBeGreaterThan(500);
  await tab(page, "품목").click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page).toHaveURL(/\/items\?status=waiting$/);

  await page.getByRole("link").filter({ hasText: "원래 품목" }).first().click();
  await expect(page).toHaveURL(/\/items\/item-1/);
  await tab(page, "품목").click();
  await expect(page).toHaveURL(/\/items$/);
});

test("품목 목록을 내려도 검색창·상태 칩·품목 등록 버튼은 화면 위에 남는다", async ({ page }) => {
  await importFixture(page, (db) => {
    for (let i = 0; i < 25; i++) db.item.create({ data: { genre: "장르", character: "캐릭터", itemType: "인형", detail: `긴 목록 품목 ${i}`, quantity: 1, price: 1000, purchasedAt: new Date(), isPhysical: true } });
  });
  await page.goto("/items");
  await expect(page.getByText("긴 목록 품목 24")).toBeVisible();
  await expect.poll(() => page.evaluate(() => { window.scrollTo(0, 1500); return window.scrollY; })).toBeGreaterThan(1000);
  for (const target of [page.getByLabel("품목 검색"), page.getByRole("group", { name: "상태 필터" }), page.getByRole("link", { name: "+ 품목 등록" })]) {
    const box = (await target.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeLessThan(120);
  }
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: /^현물 \d/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "개 품목" })).toHaveText("25개 품목");
  // 페이지가 옆으로 밀리지 않는다.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("발송 달력: 날짜를 누르면 달력 아래에 그날 품목이 펼쳐지고, 상세에서 돌아와도 그대로", async ({ page }) => {
  const now = new Date();
  const day = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 12));
  const month = `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, "0")}`;
  const m = day.getUTCMonth() + 1;
  await importFixture(page, (db) => {
    db.item.create({ data: { id: "day-item", genre: "장르", character: "날짜캐릭터", itemType: "인형", detail: "12일 발송 품목", quantity: 1, price: 1000, purchasedAt: new Date(), expectedShipDate: day, shipDateApprox: false } });
  });
  await page.goto(`/shipments?view=calendar&month=${month}`);
  const dayButton = page.getByRole("button", { name: `${m}월 12일 발송 1개` });
  await dayButton.click();
  await expect(dayButton).toHaveAttribute("aria-pressed", "true");
  const panel = page.getByRole("region", { name: `${m}월 12일 발송 예정` });
  await expect(panel).toContainText("12일 발송 품목");
  await expect(page).toHaveURL(new RegExp(`/shipments\\?view=calendar&month=${month}&date=${month}-12$`));

  await panel.getByRole("link").filter({ hasText: "12일 발송 품목" }).click();
  await expect(page).toHaveURL(/\/items\/day-item/);
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(panel).toContainText("12일 발송 품목");

  // 다시 누르거나 닫기를 누르면 접힌다.
  await page.getByRole("button", { name: `${m}월 12일 발송 1개` }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole("button", { name: `${m}월 12일 발송 1개` }).click();
  await panel.getByRole("button", { name: "닫기" }).click();
  await expect(panel).toHaveCount(0);

  // 예전 날짜 화면 주소도 그 날짜를 펼친 달력으로 열린다.
  await page.goto(`/shipments?view=day&date=${month}-12`);
  await expect(panel).toContainText("12일 발송 품목");
});

test("백업: 공유 창으로 보내기, 거절되면 한 번 더 눌러 공유, .txt로 받은 백업도 불러오기", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { shared: { name: string; type: string; text: string }[]; shareCalls: number };
    w.shared = []; w.shareCalls = 0;
    // 안드로이드 크롬처럼 .json은 거절하고 .txt만 공유할 수 있는 기기로 흉내 낸다.
    navigator.canShare = (data?: ShareData) => !!data?.files?.every((file) => file.name.endsWith(".txt"));
    navigator.share = async (data?: ShareData) => {
      w.shareCalls++;
      if (w.shareCalls === 1) throw new DOMException("activation expired", "NotAllowedError");
      for (const file of data?.files ?? []) w.shared.push({ name: file.name, type: file.type, text: await file.text() });
    };
  });
  await importFixture(page);
  await page.goto("/backup");
  const share = page.getByRole("button", { name: /^공유하기/ });
  await share.click();
  await expect(page.getByText("백업 파일을 준비했어요. 공유하기를 한 번 더 눌러 주세요.")).toBeVisible();
  await share.click();
  await expect(page.getByText(/^백업 파일을 공유했습니다: 품목 1개 · 사진 1개/)).toBeVisible();
  const shared = await page.evaluate(() => (window as unknown as { shared: { name: string; type: string; text: string }[] }).shared);
  expect(shared).toHaveLength(1);
  expect(shared[0].name).toMatch(/^expense-tracker-backup-\d{4}-\d{2}-\d{2}\.txt$/);
  expect(shared[0].type).toBe("text/plain");

  await page.getByLabel("백업 파일").setInputFiles({ name: shared[0].name, mimeType: "text/plain", buffer: Buffer.from(shared[0].text) });
  await expect(page.getByText("품목 1개 · 판매 0개 · 행사 1개 · 체크리스트 1개 · 사진 1개")).toBeVisible();
});

test("백업: 공유를 못 하는 기기에서는 공유하기 버튼이 없다", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, "canShare", { value: undefined }); });
  await page.goto("/backup");
  await expect(page.getByRole("button", { name: "다운로드", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^공유하기/ })).toHaveCount(0);
});

test("행사 화면 켜두기: 켜면 화면 잠금을 요청하고, 기억했다가 다시 들어와도 켜지며, 화면을 떠나면 푼다", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { wake: { requested: number; released: number } };
    w.wake = { requested: 0, released: 0 };
    Object.defineProperty(navigator, "wakeLock", { value: { request: async () => {
      w.wake.requested++;
      const sentinel = { released: false, release: async () => { if (!sentinel.released) { sentinel.released = true; w.wake.released++; } } };
      return sentinel;
    } } });
  });
  await importFixture(page);
  const wake = () => page.evaluate(() => (window as unknown as { wake: { requested: number; released: number } }).wake);
  await page.goto("/events/event-1");
  const toggle = page.getByRole("button", { name: "화면 켜두기" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  expect((await wake()).requested).toBe(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await wake()).requested).toBe(1);

  await tab(page, "홈").click();
  await expect.poll(async () => (await wake()).released).toBe(1);
  await page.goto("/events/event-1");
  await expect(page.getByRole("button", { name: "화면 켜두기" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await wake()).requested).toBe(1);
  await page.getByRole("button", { name: "화면 켜두기" }).click();
  await expect.poll(async () => (await wake()).released).toBe(1);
});

test("앱 확인창: 휴대폰에서는 화면 아래에서 올라오고, 취소·뒤로(Esc)하면 아무것도 바뀌지 않는다", async ({ page }) => {
  await importFixture(page);
  await page.goto("/backup");
  const backup = fixture((db) => { db.item.create({ data: { genre: "장르", character: "캐릭터", itemType: "인형", detail: "교체될 품목", quantity: 1, price: 1000, purchasedAt: new Date() } }); });
  await page.getByLabel("백업 파일").setInputFiles({ name: "next.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  const restore = page.getByRole("button", { name: "불러오기 (기존 데이터 교체)" });
  await restore.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("모든 데이터를 선택한 백업으로 교체할까요?");
  const box = (await sheet.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThan(2);
  expect(box.width).toBeGreaterThan(viewport.width - 2);
  await sheet.getByRole("button", { name: "취소", exact: true }).click();
  await expect(sheet).toHaveCount(0);
  await restore.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(page.getByText("백업을 이 기기에 저장했습니다.")).toHaveCount(0);
  await page.goto("/items");
  await expect(page.getByText("교체될 품목")).toHaveCount(0);
  await expect(page.getByText("원래 품목").first()).toBeVisible();
});

test("달 넘기기 띠: 끄는 동안 옆 달이 이어 붙어 손가락을 따라오고, 연월 줄은 그대로, 조금만 끌면 제자리", async ({ page }) => {
  await importFixture(page);
  await page.goto("/shipments");
  const now = new Date();
  const label = page.getByText(`${now.getFullYear()}년 ${now.getMonth() + 1}월`, { exact: true });
  const strip = page.getByRole("group", { name: /달력$/ });
  const panels = strip.locator(":scope > div > div");
  await expect(panels).toHaveCount(1);
  const labelBefore = (await label.boundingBox())!;
  const panelBefore = (await panels.first().boundingBox())!;
  const box = (await strip.boundingBox())!;
  const init = { pointerType: "touch", pointerId: 9, isPrimary: true };
  const x = box.x + box.width / 2, y = box.y + 60;
  await strip.dispatchEvent("pointerdown", { ...init, clientX: x, clientY: y });
  await strip.dispatchEvent("pointermove", { ...init, clientX: x - 60, clientY: y });
  // 이전 달은 지난 미수령 품목이 없어 막혀 있으니, 다음 달만 이어 붙는다.
  await expect(panels).toHaveCount(2);
  const [current, next] = [(await panels.nth(0).boundingBox())!, (await panels.nth(1).boundingBox())!];
  expect(Math.abs(current.x - (panelBefore.x - 60))).toBeLessThan(2);
  expect(Math.abs(next.x - (current.x + current.width + 16))).toBeLessThan(2);
  expect(next.x).toBeLessThan(box.x + box.width);
  const labelDuring = (await label.boundingBox())!;
  expect(Math.abs(labelDuring.x - labelBefore.x)).toBeLessThan(1);
  // 천천히 조금만 끌다 놓으면(빠르게 튕긴 게 아니면) 원래 달로 돌아온다.
  await page.waitForTimeout(400);
  await strip.dispatchEvent("pointerup", { ...init, clientX: x - 60, clientY: y });
  await expect(panels).toHaveCount(1);
  await expect(label).toBeVisible();
  await expect.poll(async () => Math.abs((await panels.first().boundingBox())!.x - panelBefore.x)).toBeLessThan(1);
});

test("사진 자르기: 길게 눌러도 이미지 메뉴가 뜨지 않고, 빈 곳을 눌러도 박스 유지, 변을 잡고 크기 조절", async ({ page }) => {
  await importFixture(page);
  await page.goto("/items/item-1?mode=edit");
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 400; canvas.height = 400;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#3399ff"; ctx.fillRect(0, 0, 400, 400);
    return canvas.toDataURL("image/png");
  });
  await page.getByLabel("사진 선택", { exact: true }).setInputFiles({ name: "blue.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") });
  const dialog = page.locator("dialog[open]");
  const menuBlocked = (target: import("@playwright/test").Locator) => target.evaluate((el) => !el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
  expect(await menuBlocked(dialog.locator("img"))).toBe(true);
  await page.getByRole("button", { name: "다음: 자르기", exact: true }).click();
  const selection = dialog.locator(".ReactCrop__crop-selection");
  await expect(selection).toBeVisible();
  expect(await menuBlocked(dialog.locator("img"))).toBe(true);
  const before = (await selection.boundingBox())!;

  // 박스 바깥 빈 곳(사진 왼쪽 위 가장자리)을 눌렀다 떼도 박스는 그대로다.
  const image = (await dialog.locator(".ReactCrop").boundingBox())!;
  await page.mouse.move(image.x + 3, image.y + 3);
  await page.mouse.down(); await page.mouse.up();
  await page.waitForTimeout(100);
  const afterTap = (await selection.boundingBox())!;
  expect(Math.abs(afterTap.width - before.width)).toBeLessThan(1);
  expect(Math.abs(afterTap.height - before.height)).toBeLessThan(1);

  // 터치 화면에서도 변 가운데 손잡이가 보이고, 위쪽 변을 끌면 높이만 줄어든다.
  const top = dialog.locator(".ReactCrop__drag-handle.ord-n");
  await expect(top).toBeVisible();
  const handle = (await top.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 + 60, { steps: 5 });
  await page.mouse.up();
  const afterEdge = (await selection.boundingBox())!;
  expect(Math.abs(afterEdge.width - before.width)).toBeLessThan(1);
  expect(before.height - afterEdge.height).toBeGreaterThan(40);
  await expect(dialog.locator(".ReactCrop__drag-bar.ord-e")).toBeVisible();
});

test("품목 탭 판매 예정·사용함 빼기: 다른 필터와 함께 쓰고, 주소·상세에서 돌아와도 유지", async ({ page }) => {
  await importFixture(page, (db) => {
    db.item.create({ data: { id: "sell-item", genre: "장르", character: "캐릭터", itemType: "인형", detail: "팔 예정 인형", quantity: 1, price: 1000, isPhysical: true, holdPlan: "sell" } });
    db.item.create({ data: { id: "keep-item", genre: "장르", character: "캐릭터", itemType: "인형", detail: "소장 인형", quantity: 1, price: 1000, isPhysical: true, holdPlan: "keep" } });
    db.item.create({ data: { id: "used-item", genre: "장르", character: "캐릭터", itemType: "인형", detail: "다 쓴 스티커", quantity: 1, price: 1000, isPhysical: true, holdPlan: "used" } });
  });
  await page.goto("/items");
  const toggle = page.getByRole("button", { name: "판매 예정·사용함 빼기" });
  const count = page.getByRole("status").filter({ hasText: "개 품목" });
  await expect(count).toHaveText("4개 품목");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/hideSell=1/);
  await expect(count).toHaveText("2개 품목");
  await expect(page.getByRole("link").filter({ hasText: "팔 예정 인형" })).toHaveCount(0);
  await expect(page.getByRole("link").filter({ hasText: "다 쓴 스티커" })).toHaveCount(0);
  // 상태 칩 개수도 빼고 센다.
  await expect(page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: /^현물 / })).toHaveText(/현물 1/);
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: /^현물 / }).click();
  await expect(page.getByRole("link").filter({ hasText: "소장 인형" })).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "팔 예정 인형" })).toHaveCount(0);

  await page.getByRole("link").filter({ hasText: "소장 인형" }).click();
  await page.getByRole("link", { name: "← 뒤로가기" }).click();
  await expect(page.getByRole("button", { name: "판매 예정·사용함 빼기" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link").filter({ hasText: "팔 예정 인형" })).toHaveCount(0);
  // 판매 예정만 골라 보면 빼기 버튼은 숨고, 판매 예정 품목이 보인다.
  await page.getByRole("group", { name: "상태 필터" }).getByRole("button", { name: /^판매 예정 / }).click();
  await expect(page.getByRole("button", { name: "판매 예정·사용함 빼기" })).toHaveCount(0);
  await expect(page.getByRole("link").filter({ hasText: "팔 예정 인형" })).toBeVisible();
});

test("품목 탭은 캐릭터 > 시리즈 > 물품 종류로 묶고(사진 보기는 종류 제목 없이 이어 채우고 현물 칩은 숨김), 판매 예정 빼기는 다시 열어도 기억한다", async ({ page }) => {
  await importFixture(page, (db) => {
    db.itemType.create({ data: { name: "키링" } });
    db.item.create({ data: { genre: "장르", character: "캐릭터", itemType: "키링", detail: "시리즈 없는 키링", quantity: 1, price: 1000, isPhysical: true } });
    db.item.create({ data: { genre: "장르", character: "캐릭터", series: "겨울 시리즈", itemType: "인형", detail: "겨울 인형", quantity: 1, price: 1000, isPhysical: true } });
    db.item.create({ data: { genre: "장르", character: "캐릭터", series: "겨울 시리즈", itemType: "인형", detail: "겨울 인형 둘째", quantity: 1, price: 1000, isPhysical: true } });
    db.item.create({ data: { genre: "장르", character: "캐릭터", series: "겨울 시리즈", itemType: "키링", detail: "겨울 키링", quantity: 1, price: 1000, isPhysical: true, holdPlan: "sell" } });
  });
  await page.goto("/items");
  const section = page.getByRole("region", { name: "장르 캐릭터" });
  // 캐릭터 제목은 하나, 그 아래 시리즈 없는 품목의 물품 종류 → 시리즈 제목 → 시리즈 안의 물품 종류 순서.
  await expect(section.getByRole("heading", { level: 3 })).toHaveText(["캐릭터5"]);
  await expect(section.getByRole("heading", { level: 4 })).toHaveText(["겨울 시리즈3"]);
  await expect(section.getByRole("heading", { level: 5 })).toHaveText(["인형 1", "키링 1", "인형 2", "키링 1"]);
  await expect(section.getByRole("link").filter({ hasText: "시리즈 없는 키링" })).toContainText("현물");
  await expect(section.getByRole("link").filter({ hasText: "겨울 키링" })).toBeVisible();
  // 사진 보기는 종류 제목 없이 이어 채우고, 사진 위 칩으로 종류를 보여준다. 기본 상태인 현물 칩은 띄우지 않는다.
  await page.getByRole("button", { name: "사진 그리드 보기" }).click();
  await expect(section.getByRole("heading", { level: 5 })).toHaveCount(0);
  await expect(section.getByRole("link").filter({ hasText: "원래 품목" })).toContainText("인형");
  await expect(section.getByRole("link").filter({ hasText: "원래 품목" })).toContainText("2030년 10월");
  await expect(section.getByRole("link").filter({ hasText: "시리즈 없는 키링" })).not.toContainText("현물");
  await page.getByRole("button", { name: "목록 보기" }).click();

  await page.getByRole("button", { name: "판매 예정·사용함 빼기" }).click();
  await expect(section.getByRole("link").filter({ hasText: "겨울 키링" })).toHaveCount(0);
  await expect(section.getByRole("heading", { level: 4 })).toHaveText(["겨울 시리즈2"]);
  await expect(section.getByRole("heading", { level: 5 })).toHaveText(["인형 1", "키링 1", "인형 2"]);
  // 다른 탭에 갔다 오거나 새로 열어도 켜진 채로 유지된다.
  await tab(page, "홈").click();
  await tab(page, "품목").click();
  await expect(page.getByRole("button", { name: "판매 예정·사용함 빼기" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/items?status=physical");
  await expect(page.getByRole("button", { name: "판매 예정·사용함 빼기" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link").filter({ hasText: "겨울 키링" })).toHaveCount(0);
  await page.getByRole("button", { name: "판매 예정·사용함 빼기" }).click();
  await page.goto("/items");
  await expect(page.getByRole("button", { name: "판매 예정·사용함 빼기" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("link").filter({ hasText: "겨울 키링" })).toBeVisible();
});

test("품목 탭: 내려도 지금 보는 캐릭터 제목이 검색 영역 아래에 붙어 있고, 다음 캐릭터가 오면 바뀐다", async ({ page }) => {
  await importFixture(page, (db) => {
    for (let i = 1; i <= 12; i++) db.item.create({ data: { genre: "장르", character: "다른", itemType: "인형", detail: `다른 품목 ${i}`, quantity: 1, price: 1000, isPhysical: true } });
    // 뒤 섹션도 길어야 그 제목이 붙을 만큼 내릴 수 있다.
    for (let i = 1; i <= 12; i++) db.item.create({ data: { genre: "장르", character: "캐릭터", itemType: "인형", detail: `내 품목 ${i}`, quantity: 1, price: 1000, isPhysical: true } });
  });
  await page.goto("/items");
  const header = page.getByRole("group", { name: "상태 필터" }).locator("..");
  const other = page.getByRole("region", { name: "장르 다른" }).getByRole("heading", { level: 3 });
  const mine = page.getByRole("region", { name: "장르 캐릭터" }).getByRole("heading", { level: 3 });
  const headerBottom = async () => (await header.boundingBox())!.y + (await header.boundingBox())!.height;
  const top = async (heading: Locator) => (await heading.boundingBox())!.y;
  await expect(page.getByRole("link").filter({ hasText: "다른 품목 12" })).toBeVisible();
  // 다른 캐릭터 섹션 중간까지 내리면 그 제목이 검색 영역 바로 아래에 남아 있다.
  await page.getByRole("link").filter({ hasText: "다른 품목 8" }).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 300));
  await expect.poll(async () => Math.abs((await top(other)) - (await headerBottom()))).toBeLessThan(12);
  // 다음 캐릭터 섹션으로 넘어가면 그 제목이 같은 자리에 붙고, 앞 캐릭터 제목은 밀려 올라간다.
  await page.getByRole("link").filter({ hasText: "내 품목 6" }).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 300));
  await expect.poll(async () => Math.abs((await top(mine)) - (await headerBottom()))).toBeLessThan(12);
  expect(await top(other)).toBeLessThan(await headerBottom());
});

test("수량 나누기: 남은 수량 일부를 떼어 보유 계획을 따로 정하고, 다시 합치기", async ({ page }) => {
  await importFixture(page, (db) => {
    db.item.create({ data: { id: "sticker", genre: "장르", character: "캐릭터", itemType: "인형", detail: "스티커", quantity: 3, price: 2000, shippingFee: 3000, isPhysical: true, holdPlan: "keep", purchasedAt: new Date("2026-12-01") } });
  });
  await page.goto("/items/sticker");
  const info = page.locator("dl");
  await expect(info).toContainText("수량3개");
  await page.getByText("수량 나누기", { exact: true }).click();
  await page.getByLabel("따로 뺄 개수 (최대 2개)").fill("1");
  await page.getByRole("group", { name: "떼어낸 몫의 보유 계획" }).getByRole("button", { name: "판매 예정" }).click();
  await page.getByRole("button", { name: "나누기", exact: true }).click();
  // 원래 품목은 수량과 배송비가 줄고 보유 계획은 그대로, 떼어낸 몫은 같은 물품 구매 건으로 묶인다.
  await expect(info).toContainText("수량2개");
  await expect(info).toContainText("배송비2,000원");
  await expect(page.getByRole("group", { name: "보유 계획" }).getByRole("button", { name: "소장" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/구매 2건 · 총 수량 3/)).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: "2번째 구매" })).toContainText("판매 예정");

  await page.goto("/items");
  const cards = page.getByRole("link").filter({ hasText: "스티커" });
  await expect(cards).toHaveCount(2);
  await expect(cards.filter({ hasText: "판매 예정" })).toContainText("2,000원");
  await expect(cards.filter({ hasText: "판매 예정" })).toContainText("배송비 1,000원");
  await expect(cards.filter({ hasText: "소장" })).toContainText("2,000원 × 2");

  // 원래 품목에서 다시 합치면 수량·배송비가 돌아오고 떼어낸 구매 건은 사라진다.
  await cards.filter({ hasText: "소장" }).click();
  await page.getByRole("button", { name: "2번째 구매 건과 다시 합치기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "합치기", exact: true }).click();
  await expect(info).toContainText("수량3개");
  await expect(info).toContainText("배송비3,000원");
  await expect(page.getByRole("button", { name: /다시 합치기/ })).toHaveCount(0);
  await page.goto("/items");
  await expect(page.getByRole("link").filter({ hasText: "스티커" })).toHaveCount(1);
});
