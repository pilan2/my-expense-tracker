"use client";

import { useEffect, useRef, useState } from "react";
import { getItemsByGenre } from "@/lib/items";
import { getCatalogOrderMaps, compareNameByCatalogOrder, compareCharacterByCatalogOrder } from "@/lib/catalog";
import { BackButton } from "@/components/back-button";
import { ItemCardWithDelivery } from "@/components/item-card-with-delivery";
import { ProductGroupCard } from "@/components/product-group-card";
import { collapseProductGroups } from "@/lib/product-groups";
import { itemHref } from "@/lib/nav";
import { EmptyState, PageHeader } from "@/components/ui";
import { ItemGridCard } from "@/components/item-grid-card";
import { ItemViewToggle } from "@/components/item-view-toggle";
import { readItemView, saveItemView } from "@/lib/item-view";
import type { ItemView } from "@/lib/item-filter";

type GenreItem = ReturnType<typeof getItemsByGenre>[number];

function groupByItemType(items: GenreItem[], itemTypeOrder: Map<string, number>) {
  const map = new Map<string, GenreItem[]>();
  for (const item of items) {
    if (!map.has(item.itemType)) map.set(item.itemType, []);
    map.get(item.itemType)!.push(item);
  }
  return [...map.entries()]
    .map(([itemType, itemTypeItems]) => ({ itemType, items: itemTypeItems }))
    .sort((a, b) => compareNameByCatalogOrder(itemTypeOrder, a.itemType, b.itemType));
}

const cardClass = "block rounded-2xl border border-line bg-surface shadow-card p-3";

// 같은 물품으로 묶인 구매 건은 카드 하나로 접어서 보여준다.
function ItemList({ items, from, view }: { items: GenreItem[]; from: string; view: ItemView }) {
  if (view === "grid") {
    return (
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {collapseProductGroups(items).map((entry) => (
          <li key={entry.key}>
            <ItemGridCard item={entry.items[0]} href={itemHref(entry.items[0].id, from)}
              badge={entry.items.length > 1 ? `${entry.items.length}건` : undefined}
              total={entry.items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)} />
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {collapseProductGroups(items).map((entry) => (
        <li key={entry.key}>
          {entry.items.length > 1 ? (
            <ProductGroupCard purchases={entry.items} from={from} className={cardClass} />
          ) : (
            <ItemCardWithDelivery {...entry.items[0]} href={itemHref(entry.items[0].id, from)}
              className={cardClass} showGenreCharacter={false} showItemType={false} />
          )}
        </li>
      ))}
    </ul>
  );
}

// 한 캐릭터 안에서는 시리즈 없는 품목을 먼저 물품 종류별로, 시리즈가 있으면 시리즈 > 물품 종류로 묶는다.
function CharacterItems({ items, from, itemTypeOrder, view }: { items: GenreItem[]; from: string; itemTypeOrder: Map<string, number>; view: ItemView }) {
  const withoutSeries = groupByItemType(items.filter((item) => !item.series), itemTypeOrder);
  const seriesNames = [...new Set(items.flatMap((item) => (item.series ? [item.series] : [])))].sort((a, b) => a.localeCompare(b, "ko"));
  return (
    <div className="flex flex-col gap-6">
      {withoutSeries.map((group) => (
        <div key={group.itemType}>
          <h3 className="mb-2 text-sm font-semibold text-muted">{group.itemType}</h3>
          <ItemList items={group.items} from={from} view={view} />
        </div>
      ))}
      {seriesNames.map((series) => (
        <div key={series}>
          <h3 className="mb-2 border-l-4 border-accent/60 pl-2 text-base font-bold">{series}</h3>
          <div className="flex flex-col gap-3">
            {groupByItemType(items.filter((item) => item.series === series), itemTypeOrder).map((group) => (
              <div key={group.itemType}>
                <h4 className="mb-2 text-sm font-semibold text-muted">{group.itemType}</h4>
                <ItemList items={group.items} from={from} view={view} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BrowseGenrePage({
  params,
  searchParams,
}: {
  params: { genre: string };
  searchParams: { character?: string };
}) {
  const genre = decodeURIComponent(params.genre);
  const [view, setView] = useState<ItemView>(() => readItemView() ?? "list");
  const [items, orderMaps] = [getItemsByGenre(genre), getCatalogOrderMaps()] as const;
  const characters = [...new Set(items.map((item) => item.character))]
    .sort((a, b) => compareCharacterByCatalogOrder(orderMaps.character, genre, a, b));
  const [picked, setPicked] = useState<string | null>(searchParams.character ?? null);
  const selected = picked && characters.includes(picked) ? picked : null;
  const genreHref = `/browse/${encodeURIComponent(genre)}`;
  const characterHref = (character: string) => `${genreHref}?character=${encodeURIComponent(character)}`;
  const chipRowRef = useRef<HTMLDivElement>(null);

  // 칩을 누를 때마다 화면을 다시 열면 좌우로 스크롤한 칩 줄이 맨 왼쪽으로 돌아가므로,
  // 그 자리에서 목록만 거르고 주소는 조용히 바꿔 뒤로가기·새로고침 때도 같은 필터로 열리게 한다.
  function pick(character: string | null) {
    setPicked(character);
    try { history.replaceState(history.state, "", character ? characterHref(character) : genreHref); } catch {}
  }
  // 상세에서 돌아와 화면이 새로 열렸을 때는 고른 칩이 칩 줄 안에 보이도록 맞춘다.
  useEffect(() => {
    chipRowRef.current?.querySelector<HTMLElement>("[aria-pressed='true']")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, []);
  const from = selected ? characterHref(selected) : genreHref;
  const shownCharacters = selected ? [selected] : characters;
  const chipClass = (active: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-sm ${active ? "border-accent bg-accent font-semibold text-on-accent" : "border-line bg-surface"}`;

  return (
    <div className="box-border mx-auto w-full max-w-3xl overflow-x-hidden p-5 sm:p-6">
      <BackButton href="/" />
      <PageHeader title={genre} action={<ItemViewToggle view={view} onChange={(next) => { setView(next); saveItemView(next); }} />} />

      {/* 캐릭터는 들어가서 고르는 단계가 아니라, 전체 목록을 좁히는 필터로 쓴다. */}
      {characters.length > 1 && (
        <div ref={chipRowRef} role="group" aria-label="캐릭터 필터" className="-mx-5 mb-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-6 sm:px-6">
          <button type="button" aria-pressed={!selected} onClick={() => pick(null)} className={chipClass(!selected)}>
            전체 <span className="ml-1 opacity-70">{items.length}</span>
          </button>
          {characters.map((character) => (
            <button key={character} type="button" aria-pressed={selected === character} onClick={() => pick(character)} className={chipClass(selected === character)}>
              {character} <span className="ml-1 opacity-70">{items.filter((item) => item.character === character).length}</span>
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState>보유 중인 품목이 없습니다.</EmptyState>
      ) : (
        <div className="flex flex-col gap-10">
          {shownCharacters.map((character) => (
            <section key={character} aria-label={character}>
              {/* 캐릭터가 하나뿐이거나 이미 골랐으면 제목이 필터와 겹치므로 생략한다. */}
              {characters.length > 1 && !selected && (
                <h2 className="mb-4 flex items-baseline gap-2 rounded-xl bg-accent-soft px-3 py-2 text-lg font-bold text-accent-ink">
                  {character}
                  <span className="text-sm font-medium opacity-70">{items.filter((item) => item.character === character).length}</span>
                </h2>
              )}
              <CharacterItems items={items.filter((item) => item.character === character)} from={from} itemTypeOrder={orderMaps.itemType} view={view} />
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
