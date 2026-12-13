"use client";

import type { HoldPlan } from "@/lib/local/models";
import { useEffect, useRef, useState } from "react";
import { LocalForm } from "@/components/local-form";
import { assignShippingFee } from "@/lib/actions/shipping";
import { bulkSetHoldPlan } from "@/lib/actions/items";
import { canHideSell, itemFilterHref, itemStatusFilters, matchesItemFilter, type ItemFilter, type ItemStatusFilter } from "@/lib/item-filter";
import { ItemGridCard } from "@/components/item-grid-card";
import { ItemViewToggle } from "@/components/item-view-toggle";
import { saveHideSell, saveItemView } from "@/lib/item-view";
import { ItemCardWithDelivery } from "@/components/item-card-with-delivery";
import { itemHref } from "@/lib/nav";
import { buttonClass, inputClass, itemTypeChipClass, EmptyState } from "@/components/ui";
import { ManwonInput } from "@/components/manwon-input";
import { compareNameByCatalogOrder } from "@/lib/catalog";
import Link from "@/lib/local/navigation";

type Item = Omit<Parameters<typeof ItemCardWithDelivery>[0], "href"> & {
  maker: string | null; organizer: string | null; memo: string | null; holdPlan: HoldPlan | null;
};
type Subgroup = { character: string; series: string | null; items: Item[] };
type GenreGroup = { genre: string; subgroups: Subgroup[] };

export function ItemsSelectableList({
  groups,
  itemTypeOrder,
  initial,
}: {
  groups: GenreGroup[];
  itemTypeOrder: Map<string, number>;
  initial: Required<ItemFilter>;
}) {
  // 선택 모드: 묶음 판매·배송비 나누기("sale") 또는 보유 계획 한꺼번에 지정("plan").
  const [mode, setMode] = useState<"sale" | "plan" | null>(null);
  const selectMode = mode !== null;
  const setSelectMode = (on: boolean) => setMode(on ? "sale" : null);
  const [filter, setFilter] = useState(initial);
  const { q: query, status, view, genre, character, hideSell } = filter;
  const pendingOnly = status === "shipping-fee";
  const from = itemFilterHref(filter);
  // 선택 모드에서는 체크박스가 필요해 목록 보기로만 보여준다.
  const showGrid = view === "grid" && !selectMode;
  // 캐릭터 제목을 검색 영역 바로 아래에 붙이려면 그 높이가 필요하다. 휴대폰 글꼴 크기 설정에 따라
  // 달라지므로 고정값 대신 실제 높이를 따라간다.
  const stickyRef = useRef<HTMLDivElement>(null);
  const [stickyHeight, setStickyHeight] = useState(0);
  useEffect(() => {
    const element = stickyRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setStickyHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // 입력할 때마다 화면을 다시 열면 검색창 포커스가 사라지므로, 주소만 조용히 바꿔서
  // 상세에서 돌아왔을 때와 새로고침 때 같은 검색 결과를 다시 보여준다.
  function update(changes: Partial<Required<ItemFilter>>) {
    const next = { ...filter, ...changes };
    // 장르를 바꾸면 이전 장르의 캐릭터 선택은 뜻이 없어진다.
    if (changes.genre !== undefined && changes.genre !== genre) next.character = null;
    setFilter(next);
    if (next.view !== view) saveItemView(next.view);
    if (next.hideSell !== hideSell) saveHideSell(next.hideSell);
    if (next.status !== status) setSelectMode(false);
    try { history.replaceState(history.state, "", itemFilterHref(next)); } catch {}
  }
  const narrowing = { genre, character, hideSell };
  function byItemType(items: Item[]) {
    const map = new Map<string, Item[]>();
    for (const item of items) map.set(item.itemType, [...(map.get(item.itemType) ?? []), item]);
    return [...map.entries()].sort((a, b) => compareNameByCatalogOrder(itemTypeOrder, a[0], b[0]));
  }
  // 품목이 1개뿐인 종류마다 제목 줄을 달면 스크롤만 길어지므로, 이어지는 1개짜리 종류는 제목 없이 한 덩어리로
  // 모으고(itemType: null) 카드 안 칩으로 종류를 보여준다. 2개 이상인 종류만 제목을 단다.
  function typeBlocks(items: Item[]) {
    const blocks: { itemType: string | null; items: Item[] }[] = [];
    for (const [itemType, typeItems] of byItemType(items)) {
      const last = blocks.at(-1);
      if (typeItems.length > 1) blocks.push({ itemType, items: typeItems });
      else if (last && last.itemType === null) last.items.push(...typeItems);
      else blocks.push({ itemType: null, items: [...typeItems] });
    }
    return blocks;
  }

  const filteredGroups = groups
    .map((genreGroup) => ({
      ...genreGroup,
      subgroups: genreGroup.subgroups
        .map((subgroup) => ({ ...subgroup, items: subgroup.items.filter((item) => matchesItemFilter(item, query, status, narrowing)) }))
        .filter((subgroup) => subgroup.items.length > 0),
    }))
    .filter((genreGroup) => genreGroup.subgroups.length > 0);
  const resultCount = filteredGroups.reduce((sum, g) => sum + g.subgroups.reduce((n, sg) => n + sg.items.length, 0), 0);
  const allItems = groups.flatMap((g) => g.subgroups.flatMap((sg) => sg.items));
  const countFor = (option: ItemStatusFilter) => allItems.filter((item) => matchesItemFilter(item, query, option, narrowing)).length;
  // 장르·캐릭터 선택지의 개수는 다른 조건(검색·상태·판매 예정 빼기)만 적용한 값이다.
  const countIn = (g: string, c?: string) =>
    allItems.filter((item) => matchesItemFilter(item, query, status, { genre: g, character: c, hideSell })).length;
  const genreNames = groups.map((g) => g.genre);
  if (genre && !genreNames.includes(genre)) genreNames.push(genre);
  const characterNames = genre
    ? [...new Set(groups.find((g) => g.genre === genre)?.subgroups.map((sg) => sg.character) ?? [])]
    : [];
  if (genre && character && !characterNames.includes(character)) characterNames.push(character);

  return (
    <>
      {/* 긴 목록을 내려도 검색과 상태 칩은 화면 위에 남아 바로 바꿀 수 있게 한다. */}
      <div ref={stickyRef} className="sticky top-0 z-20 -mx-6 mb-3 flex flex-col gap-2 border-b border-line bg-background/95 px-6 pt-2 pb-2 backdrop-blur">
        <div className="flex gap-2">
        <input
          type="search"
          aria-label="품목 검색"
          placeholder="이름·캐릭터·메모 검색"
          value={query}
          onChange={(event) => update({ q: event.target.value })}
          // 모바일 키보드의 검색 버튼은 키보드만 닫는다.
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
          className={`${inputClass} min-w-0 flex-1`}
        />
        <Link href="/items/new" className={`${buttonClass()} shrink-0 whitespace-nowrap px-3`}>+ 품목 등록</Link>
        </div>
        <div role="group" aria-label="상태 필터" className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1">
          {itemStatusFilters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              aria-pressed={status === filter.id}
              onClick={() => update({ status: filter.id })}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm ${
                status === filter.id
                  ? "border-accent bg-accent font-semibold text-on-accent"
                  : "border-line bg-surface"
              }`}
            >
              {filter.label} <span className="opacity-70">{countFor(filter.id)}</span>
            </button>
          ))}
        </div>
      </div>
      {/* 예전 장르 화면 대신, 전체 목록을 장르·캐릭터로 좁혀 본다. */}
      <div className="mb-2 grid grid-cols-2 gap-2">
        <select aria-label="장르 필터" value={genre ?? ""} onChange={(event) => update({ genre: event.target.value || null })}
          className={`${inputClass} min-w-0 ${genre ? "border-accent font-semibold text-accent-ink" : ""}`}>
          <option value="">장르 전체</option>
          {genreNames.map((name) => <option key={name} value={name}>{name} ({countIn(name)})</option>)}
        </select>
        <select aria-label="캐릭터 필터" value={character ?? ""} disabled={!genre} onChange={(event) => update({ character: event.target.value || null })}
          className={`${inputClass} min-w-0 disabled:opacity-50 ${character ? "border-accent font-semibold text-accent-ink" : ""}`}>
          <option value="">{genre ? "캐릭터 전체" : "장르를 먼저 골라요"}</option>
          {characterNames.map((name) => <option key={name} value={name}>{name} ({countIn(genre!, name)})</option>)}
        </select>
      </div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <p role="status" className="text-sm text-muted">{resultCount}개 품목</p>
        <div className="flex items-center gap-2">
          {canHideSell(status) && (
            <button type="button" aria-pressed={hideSell} onClick={() => update({ hideSell: !hideSell })}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 text-sm ${hideSell ? "border-accent bg-accent font-semibold text-on-accent" : "border-line bg-surface"}`}>
              판매 예정 빼기
            </button>
          )}
          <ItemViewToggle view={view} onChange={(option) => update({ view: option })} />
        </div>
      </div>

      {resultCount === 0 ? (
        <EmptyState>
          {groups.length === 0 ? "등록된 품목이 없습니다." : pendingOnly && !query.trim() ? "배송비 미정인 품목이 없습니다." : "조건에 맞는 품목이 없습니다."}
        </EmptyState>
      ) : (
      <LocalForm action={async (form) => {
        if (mode === "plan") { await bulkSetHoldPlan(form); setMode(null); return; }
        await assignShippingFee(form);
      }}>
      <div className={selectMode ? "mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 text-sm shadow-card sm:flex-row sm:items-end" : "mb-4"}>
        {mode === "plan" ? (
          <>
            <label className="flex flex-1 flex-col gap-1">
              <span className="font-medium">고른 품목의 보유 계획</span>
              <select name="holdPlan" defaultValue="sell" className={inputClass}>
                <option value="sell">판매 예정</option>
                <option value="keep">소장</option>
                <option value="">미정</option>
              </select>
            </label>
            <div className="flex gap-2">
              <button type="submit" className={buttonClass()}>지정</button>
              <button type="button" onClick={() => setMode(null)} className={buttonClass("secondary")}>취소</button>
            </div>
          </>
        ) : selectMode ? (
          <>
            {pendingOnly && (
              <label className="flex flex-1 flex-col gap-1">
                <span className="font-medium">
                  함께 받은 품목을 고르고 총 배송비(만원)를 입력하세요. 수량 비율로 나눠요.
                </span>
                <ManwonInput
                  name="totalShippingFee"
                  className={inputClass}
                />
              </label>
            )}
            <div className="flex gap-2">
              {pendingOnly ? (
                <button
                  type="submit"
                  className={buttonClass()}
                >
                  배송비 나누기
                </button>
              ) : (
                <button
                  type="submit"
                  formMethod="get"
                  formAction="/items/bulk-sale"
                  className={buttonClass()}
                >
                  선택 완료 →
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectMode(false)}
                className={buttonClass("secondary")}
              >
                취소
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectMode(true)}
              className={buttonClass("secondary")}
            >
              {pendingOnly ? "배송비 나누기" : "묶음 판매"}
            </button>
            <button type="button" onClick={() => setMode("plan")} className={buttonClass("secondary")}>
              보유 계획 지정
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-10">
        {filteredGroups.map((genreGroup) => {
          // 묶음 판매(배송비 나누기가 아닐 때) 선택 중에는 이미 다 팔린 품목은 더 팔 수 없으니
          // 목록 자체에서 뺀다. 그 결과 캐릭터/장르에 남는 품목이 없으면 그 제목도 같이 숨긴다.
          const visibleSubgroups = genreGroup.subgroups
            .map((subgroup) => ({
              ...subgroup,
              items:
                (mode === "sale" && !pendingOnly) || mode === "plan"
                  ? subgroup.items.filter((item) => item.remainingQuantity > 0)
                  : subgroup.items,
            }))
            .filter((subgroup) => subgroup.items.length > 0);

          if (visibleSubgroups.length === 0) return null;

          // 같은 캐릭터의 "시리즈 없음"·시리즈별 묶음을 캐릭터 제목 하나 아래로 모은다(이미 캐릭터 순으로 이어져 있다).
          const characters: { character: string; subgroups: typeof visibleSubgroups }[] = [];
          for (const subgroup of visibleSubgroups) {
            const last = characters.at(-1);
            if (last?.character === subgroup.character) last.subgroups.push(subgroup);
            else characters.push({ character: subgroup.character, subgroups: [subgroup] });
          }

          return (
            <div key={genreGroup.genre}>
              <h2 className="mb-4 border-b-2 border-line pb-2 text-xl font-bold">{genreGroup.genre}</h2>
              <div className="flex flex-col gap-8">
                {characters.map(({ character: name, subgroups }) => (
                  <section key={name} aria-label={`${genreGroup.genre} ${name}`}>
                    {/* "기타" 장르는 캐릭터도 항상 "기타"라, 장르 제목과 중복되는 캐릭터 제목은 생략한다. */}
                    {/* 길게 내려도 지금 보는 캐릭터를 알 수 있게 검색 영역 아래에 붙여 두고, 섹션이 끝나면 다음 캐릭터로 바뀐다. */}
                    {!(genreGroup.genre === "기타" && name === "기타") && (
                      <div className="sticky z-10 -mx-6 mb-3 bg-background/95 px-6 py-1.5 backdrop-blur" style={{ top: stickyHeight }}>
                        <h3 className="flex items-baseline gap-2 rounded-xl bg-accent-soft px-3 py-2 text-lg font-bold text-accent-ink">
                          {name}
                          <span className="text-sm font-medium text-muted">{subgroups.reduce((n, sg) => n + sg.items.length, 0)}</span>
                        </h3>
                      </div>
                    )}
                    {/* 시리즈 없는 품목은 물품 종류별로 먼저, 시리즈가 있으면 시리즈 > 물품 종류로 묶는다. */}
                    <div className="flex flex-col gap-6">
                      {subgroups.map((subgroup) => (
                        <div key={subgroup.series ?? ""}>
                          {subgroup.series && (
                            <h4 className="mb-3 flex items-baseline gap-2 border-l-4 border-accent pl-2.5 text-lg font-bold">
                              {subgroup.series}
                              <span className="text-sm font-medium text-muted">{subgroup.items.length}</span>
                            </h4>
                          )}
                          {showGrid ? (
                            // 사진 보기는 종류마다 줄을 나누면 빈칸이 많이 생겨서, 종류 순서대로 빈칸 없이 이어 채운다.
                            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                              {byItemType(subgroup.items).flatMap(([itemType, typeItems]) => typeItems.map((item) => (
                                <li key={item.id}><ItemGridCard item={item} href={itemHref(item.id, from)} typeTag={itemType} /></li>
                              )))}
                            </ul>
                          ) : (
                          <div className="flex flex-col gap-4">
                            {typeBlocks(subgroup.items).map(({ itemType, items: blockItems }) => (
                              <div key={itemType ?? `single-${blockItems[0].id}`}>
                                {itemType !== null && (
                                  <h5 className="mb-2 flex items-center gap-2 text-sm">
                                    <span className={`${itemTypeChipClass} px-3 py-0.5`}>
                                      {itemType} <span className="ml-1 font-medium text-muted">{blockItems.length}</span>
                                    </span>
                                    <span aria-hidden className="h-px flex-1 bg-line" />
                                  </h5>
                                )}
                                <ul className="flex flex-col gap-2">
                                  {blockItems.map((item) => (
                                    <li key={item.id} className="flex items-start gap-3 rounded-2xl border border-line bg-surface shadow-card p-3">
                                      {selectMode && (
                                        <input type="checkbox" name="itemIds" value={item.id} className="mt-1 h-6 w-6" />
                                      )}
                                      <ItemCardWithDelivery {...item} href={itemHref(item.id, from)} itemTypeTag={itemType === null}
                                        className="flex-1" showGenreCharacter={false} showItemType={false} showSeries={false} showDeliveryAction={!selectMode} />
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      </LocalForm>
      )}
    </>
  );
}
