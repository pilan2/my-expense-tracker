import { itemDraftKey } from "@/lib/local/item-draft";
import { stageItemDraftRemoval } from "@/lib/local/database";
import { localAction } from "@/lib/local/action";

import { redirect } from "@/lib/local/navigation";
import { transactionDb as db } from "@/lib/local/repository";
import { manwonToWon } from "@/lib/money";
import { calcRemainingQuantity } from "@/lib/sales";
import { itemHref, safeRedirectTarget } from "@/lib/nav";
import { ensureInCatalog } from "@/lib/catalog";
import { uploadItemImage } from "@/lib/local/images";
import { autoAssignShippingGroup } from "@/lib/shipping-group-matching";
import { planProductLink } from "@/lib/product-groups";
import { clearPhotoIfSoldOut } from "@/lib/actions/sales";
import { canMergePurchases, maxSplitQuantity, mergeMemos, splitShippingFee } from "@/lib/item-split";

function parseItemForm(formData: FormData) {
  const isPhysical = formData.get("isPhysical") === "on";
  const expectedShipDateRaw = formData.get("expectedShipDate");
  const expectedShipMonthRaw = formData.get("expectedShipMonth");
  const maker = String(formData.get("maker") ?? "").trim();
  const organizer = String(formData.get("organizer") ?? "").trim();
  const series = String(formData.get("series") ?? "").trim();
  const purchaseLink = String(formData.get("purchaseLink") ?? "").trim();
  const memo = String(formData.get("memo") ?? "").trim();
  const holdPlanRaw = String(formData.get("holdPlan") ?? "");
  const holdPlan = holdPlanRaw === "sell" || holdPlanRaw === "keep" ? holdPlanRaw : null;

  if (!isPhysical && !expectedShipDateRaw && !expectedShipMonthRaw) {
    throw new Error("현물로 보유 중이 아니면 예상 발송일을 입력해야 합니다.");
  }

  const shippingFee = manwonToWon(String(formData.get("shippingFee") ?? "0"));
  const purchasedAtRaw = formData.get("purchasedAt");

  // 정확한 날짜를 모르고 "몇 월"까지만 아는 경우, 그 달 1일을 저장하고 shipDateApprox로
  // "정확한 날짜가 아니라 그 달 전체"임을 표시해둔다. 폼에서 두 입력 중 하나만 보여주므로
  // (조건부 렌더링), 실제로 값이 들어온 쪽을 그대로 따른다.
  let expectedShipDate: Date | null = null;
  let shipDateApprox = false;
  if (!isPhysical) {
    if (expectedShipMonthRaw) {
      expectedShipDate = new Date(`${String(expectedShipMonthRaw)}-01`);
      shipDateApprox = true;
    } else if (expectedShipDateRaw) {
      expectedShipDate = new Date(String(expectedShipDateRaw));
    }
  }

  return {
    genre: String(formData.get("genre") ?? "").trim(),
    character: String(formData.get("character") ?? "").trim(),
    series: series || null,
    itemType: String(formData.get("itemType") ?? "").trim(),
    detail: String(formData.get("detail") ?? "").trim(),
    quantity: Number(formData.get("quantity")),
    price: manwonToWon(String(formData.get("price") ?? "0")),
    // 구매일을 모르면 비워둘 수 있다 (날짜 기반 통계에서만 제외되고, 합계 통계에는 그대로 포함).
    purchasedAt: purchasedAtRaw ? new Date(String(purchasedAtRaw)) : null,
    shippingFee,
    // 배송비가 확정되어 입력됐다면, "이후 해외배송비 존재" 체크는 더 이상 의미가 없으니 자동 해제.
    hasOverseasShipping: Number(shippingFee) > 0 ? false : formData.get("hasOverseasShipping") === "on",
    maker: maker || null,
    organizer: organizer || null,
    isPhysical,
    expectedShipDate,
    shipDateApprox,
    purchaseLink: purchaseLink || null,
    memo: memo || null,
    holdPlan,
  };
}

export const createItem = localAction(async function createItem(formData: FormData) {
  const data = parseItemForm(formData);
  const sameAsId = String(formData.get("sameAsItemId") ?? "");
  const sameAs = sameAsId ? db.item.findUniqueOrThrow({ where: { id: sameAsId } }) : null;
  const entryId = sameAs ? "" : String(formData.get("checklistEntryId") ?? "");
  const entry = entryId ? db.eventChecklistItem.findUniqueOrThrow({ where: { id: entryId } }) : null;
  if (entry?.itemId) throw new Error("이미 품목과 연결된 체크리스트 항목입니다.");

  const imageFile = formData.get("image");
  // 같은 물품 추가 구매는 새 사진을 고르지 않으면 원래 품목의 사진을 함께 쓴다.
  const imageUrl = imageFile instanceof File && imageFile.size > 0 ? await uploadItemImage(imageFile)
    : sameAs && formData.get("removeImage") !== "on" ? sameAs.imageUrl : null;

  const created = await db.item.create({ data: { ...data, imageUrl } });
  if (sameAs) linkItems(sameAs.id, created.id);
  // 체크리스트 항목은 이후 연결된 품목의 최신 이름·가격·수량을 보여준다.
  if (entry) db.eventChecklistItem.update({ where: { id: entry.id }, data: { itemId: created.id } });
  await autoAssignShippingGroup(created);
  await ensureInCatalog({
    genre: data.genre,
    character: data.character,
    series: data.series,
    itemType: data.itemType,
  });
  if (formData.has("itemDraftRevision")) stageItemDraftRemoval(itemDraftKey(sameAsId || undefined, entryId || undefined), Number(formData.get("itemDraftRevision")));
  // 추가 구매 후에는 구매 건끼리 비교할 수 있도록 새 품목 화면으로 간다.
  redirect(sameAs ? itemHref(created.id, "/items") : entry ? `/events/${entry.eventId}` : "/items");
});

export const updateItem = localAction(async function updateItem(id: string, from: string, formData: FormData) {
  const data = parseItemForm(formData);

  const sales = await db.sale.findMany({ where: { itemId: id }, select: { quantitySold: true } });
  const soldQuantity = sales.reduce((sum, s) => sum + s.quantitySold, 0);
  if (calcRemainingQuantity(data.quantity, sales) < 0) {
    throw new Error(`이미 ${soldQuantity}개가 판매되어, 구매 수량을 그보다 적게 수정할 수 없습니다.`);
  }

  // 새 사진을 골랐으면 교체, "사진 삭제"만 체크했으면 비우기,
  // 둘 다 아니면 기존 사진을 그대로 둔다.
  const existing = await db.item.findUniqueOrThrow({
    where: { id },
    select: { imageUrl: true, isPhysical: true, expectedShipDate: true, shipDateApprox: true },
  });
  const imageFile = formData.get("image");
  const removeImage = formData.get("removeImage") === "on";

  let imageUrl = existing.imageUrl;
  if (imageFile instanceof File && imageFile.size > 0) {
    imageUrl = await uploadItemImage(imageFile);
  } else if (removeImage && existing.imageUrl) {
    imageUrl = null;
  }

  // 이미 현물(직접 체크했든, 수령 확인을 눌렀든)인 채로 다시 저장할 때는 폼에 발송예정일
  // 입력칸 자체가 없어서 parseItemForm이 항상 null로 돌려주는데, 그걸 그대로 반영하면 "언제
  // 발송됐는지" 기록이 저장할 때마다 지워진다. 이미 현물이었다면 기존 값을 그대로 유지한다.
  const expectedShipDate =
    data.isPhysical && existing.isPhysical ? existing.expectedShipDate : data.expectedShipDate;
  const shipDateApprox =
    data.isPhysical && existing.isPhysical ? existing.shipDateApprox : data.shipDateApprox;

  const updated = await db.item.update({
    where: { id },
    data: { ...data, expectedShipDate, shipDateApprox, imageUrl },
  });
  clearPhotoIfSoldOut(id);
  await autoAssignShippingGroup(updated);
  await ensureInCatalog({
    genre: data.genre,
    character: data.character,
    series: data.series,
    itemType: data.itemType,
  });
  // 저장 후에는 상위 목록이 아니라 이 품목의 보기 화면으로 돌아간다.
  redirect(itemHref(id, from));
});

// "배송중"(발송예정일이 지났지만 아직 못 받은 상태)인 품목을 실제로 받았을 때, 한 번 눌러서
// "배송 완료"(현물)로 바꾼다. 전에는 발송예정일이 지나면 자동으로 현물 전환됐지만, 실제로
// 받기 전까지는 배송중임을 구분해서 보여주기 위해 이제는 사용자가 직접 확인해야 한다.
export const confirmDelivery = localAction(async function confirmDelivery(id: string) {
  await db.item.update({ where: { id }, data: { isPhysical: true } });
});

export const deleteItem = localAction(async function deleteItem(id: string, from: string) {
  await db.item.delete({ where: { id } });
  redirect(safeRedirectTarget(from));
});

function linkItems(sourceId: string, targetId: string) {
  const all = db.item.findMany();
  const source = all.find(item => item.id === sourceId), target = all.find(item => item.id === targetId);
  if (!source || !target) throw new Error("연결할 품목을 찾을 수 없습니다.");
  const { groupId, ids } = planProductLink(source, target, all);
  for (const id of ids) db.item.update({ where: { id }, data: { productGroupId: groupId } });
}

export const linkSameProduct = localAction(async function linkSameProduct(id: string, targetId: string) {
  linkItems(id, targetId);
});

export const unlinkSameProduct = localAction(async function unlinkSameProduct(id: string) {
  const item = db.item.findUniqueOrThrow({ where: { id } });
  if (!item.productGroupId) return;
  db.item.update({ where: { id }, data: { productGroupId: null } });
  // 혼자 남은 품목은 비교할 대상이 없으므로 묶음을 푼다.
  const rest = db.item.findMany({ where: { productGroupId: item.productGroupId } });
  if (rest.length === 1) db.item.update({ where: { id: rest[0].id }, data: { productGroupId: null } });
});

// 한 번에 여러 개 산 물건 중 일부만 보유 계획을 다르게 하고 싶을 때, 남은 수량 일부를 같은 물품의
// 다른 구매 건으로 떼어낸다. 판매 기록·행사 체크리스트는 원래 품목에 남는다.
export const splitItem = localAction(async function splitItem(id: string, formData: FormData) {
  const item = db.item.findUniqueOrThrow({ where: { id }, include: { sales: { select: { quantitySold: true } } } });
  const max = maxSplitQuantity(calcRemainingQuantity(item.quantity, item.sales));
  const count = Number(formData.get("splitQuantity"));
  if (max < 1) throw new Error("남은 수량이 2개 이상일 때만 나눌 수 있습니다.");
  if (!Number.isInteger(count) || count < 1 || count > max) throw new Error(`따로 뺄 개수는 1~${max}개 사이로 입력해주세요.`);
  const fee = splitShippingFee(Number(item.shippingFee), item.quantity, count);
  const productGroupId = item.productGroupId ?? crypto.randomUUID();
  db.item.update({ where: { id }, data: { quantity: item.quantity - count, shippingFee: fee.kept, productGroupId } });
  db.item.create({ data: {
    genre: item.genre, character: item.character, series: item.series, itemType: item.itemType, detail: item.detail,
    quantity: count, price: item.price, purchasedAt: item.purchasedAt, hasOverseasShipping: item.hasOverseasShipping,
    shippingFee: fee.moved, maker: item.maker, organizer: item.organizer, isPhysical: item.isPhysical,
    expectedShipDate: item.expectedShipDate, shipDateApprox: item.shipDateApprox, purchaseLink: item.purchaseLink,
    memo: item.memo, imageUrl: item.imageUrl, shippingGroupId: item.shippingGroupId, productGroupId,
    holdPlan: parseHoldPlan(formData.get("holdPlan")),
  } });
});

// 나눴던 구매 건을 지금 보는 품목으로 다시 합친다. 보유 계획·배송 상태 등은 지금 보는 품목 것을 따른다.
export const mergeSplitItem = localAction(async function mergeSplitItem(id: string, otherId: string) {
  const target = db.item.findUniqueOrThrow({ where: { id } });
  const source = db.item.findUniqueOrThrow({ where: { id: otherId } });
  if (!canMergePurchases(target, source)) throw new Error("같은 구매에서 나뉜 구매 건끼리만 합칠 수 있습니다.");
  // 품목을 지우면 딸린 판매·체크리스트도 지워지므로 먼저 옮긴다.
  for (const sale of db.sale.findMany({ where: { itemId: source.id } })) db.sale.update({ where: { id: sale.id }, data: { itemId: target.id } });
  for (const entry of db.eventChecklistItem.findMany({ where: { itemId: source.id } })) db.eventChecklistItem.update({ where: { id: entry.id }, data: { itemId: target.id } });
  for (const wish of db.wish.findMany({ where: { itemId: source.id } })) db.wish.update({ where: { id: wish.id }, data: { itemId: target.id } });
  db.item.update({ where: { id }, data: {
    quantity: target.quantity + source.quantity,
    shippingFee: Number(target.shippingFee) + Number(source.shippingFee),
    hasOverseasShipping: target.hasOverseasShipping || source.hasOverseasShipping,
    memo: mergeMemos(target.memo, source.memo),
    imageUrl: target.imageUrl ?? source.imageUrl,
  } });
  db.item.delete({ where: { id: source.id } });
  clearPhotoIfSoldOut(id);
});

// 이전 버전에서 이미 다 팔린 품목에 남아 있던 사진을 한 번에 정리한다. 앱을 열 때 남은 게 있을 때만 실행한다.
export const removeSoldOutPhotos = localAction(async function removeSoldOutPhotos() {
  for (const item of db.item.findMany({ include: { sales: { select: { quantitySold: true } } } })) {
    if (item.imageUrl && calcRemainingQuantity(item.quantity, item.sales) === 0) {
      db.item.update({ where: { id: item.id }, data: { imageUrl: null } });
    }
  }
});

function parseHoldPlan(value: FormDataEntryValue | null) {
  return value === "sell" || value === "keep" ? value : null;
}

// 상세 화면에서 보유 계획만 바로 바꾼다.
export const setHoldPlan = localAction(async function setHoldPlan(id: string, formData: FormData) {
  db.item.update({ where: { id }, data: { holdPlan: parseHoldPlan(formData.get("holdPlan")) } });
});

// 기존 품목이 많아 목록에서 여러 개를 골라 보유 계획을 한꺼번에 지정한다.
export const bulkSetHoldPlan = localAction(async function bulkSetHoldPlan(formData: FormData) {
  const itemIds = [...new Set(formData.getAll("itemIds").map(String))];
  if (itemIds.length === 0) throw new Error("보유 계획을 지정할 품목을 골라주세요.");
  const holdPlan = parseHoldPlan(formData.get("holdPlan"));
  for (const id of itemIds) db.item.update({ where: { id }, data: { holdPlan } });
});
