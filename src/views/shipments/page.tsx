"use client";

import { useEffect, useRef, useState } from "react";
import Link, { replaceUrlQuietly } from "@/lib/local/navigation";
import { getShipmentsInMonth, getUpcomingShipments, getShipmentsOnDate } from "@/lib/items";
import { getMonthGrid, shiftMonth } from "@/lib/calendar";
import { parseMonthParam, monthParamString } from "@/lib/month";
import { MonthCarousel, type MonthCarouselHandle } from "@/components/month-carousel";
import { ItemCardWithDelivery } from "@/components/item-card-with-delivery";
import { itemHref } from "@/lib/nav";
import { formatShipDateLabel, formatDate } from "@/lib/dday";
import { EmptyState, linkClass } from "@/components/ui";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function monthHref(year: number, month: number) {
  return `/shipments?view=calendar&month=${monthParamString(year, month)}`;
}

function dayHref(dateStr: string) {
  return `/shipments?view=calendar&month=${dateStr.slice(0, 7)}&date=${dateStr}`;
}

export default  function ShipmentsPage({
  searchParams,
}: {
  searchParams: { view?: string; month?: string; date?: string };
}) {
  // 예전 날짜 화면 주소(view=day)는 그 날짜를 펼친 달력으로 연다.
  const initialDate = searchParams.date && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date) ? searchParams.date : undefined;
  const [viewParam, setViewParam] = useState(searchParams.view);
  const [monthParam, setMonthParam] = useState(searchParams.month ?? initialDate?.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(viewParam === "list" ? undefined : initialDate);
  const view = viewParam === "list" ? "list" : "calendar";
  // 달력·목록 전환과 달 이동은 화면을 다시 열지 않고 바꿔 스크롤이 튀지 않게 한다.
  function showView(next: "calendar" | "list") {
    setViewParam(next);
    setSelectedDate(undefined);
    replaceUrlQuietly(next === "list" ? "/shipments?view=list" : monthParam ? `/shipments?view=calendar&month=${monthParam}` : "/shipments?view=calendar");
  }
  function showMonth(year: number, month: number) {
    setMonthParam(monthParamString(year, month));
    setSelectedDate(undefined);
    replaceUrlQuietly(monthHref(year, month));
  }
  function selectDate(date: string | undefined) {
    setSelectedDate(date);
    const { year, month } = parseMonthParam(monthParam);
    replaceUrlQuietly(date ? dayHref(date) : monthHref(year, month));
  }

  return (
    <div className="box-border mx-auto w-full max-w-3xl overflow-x-hidden p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold">발송 예정</h1>
        <div className="flex gap-1 rounded-md border border-neutral-200 p-1 text-sm dark:border-neutral-800">
          <button
            type="button"
            aria-pressed={view === "calendar"}
            onClick={() => showView("calendar")}
            className={`min-h-9 rounded px-3 py-1 ${view === "calendar" ? "bg-accent text-on-accent" : ""}`}
          >
            달력
          </button>
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => showView("list")}
            className={`min-h-9 rounded px-3 py-1 ${view === "list" ? "bg-accent text-on-accent" : ""}`}
          >
            목록
          </button>
        </div>
      </div>

      <div className="mb-4 text-right text-sm">
        <Link href="/shipping-groups" className={linkClass}>
          발송 그룹 관리 →
        </Link>
      </div>

      {view === "calendar" && <CalendarView monthParam={monthParam} onMonthChange={showMonth} selectedDate={selectedDate} onSelectDate={selectDate} />}
      {view === "list" && <ListView />}
    </div>
  );
}

 function CalendarView({ monthParam, onMonthChange, selectedDate, onSelectDate }: {
  monthParam?: string; onMonthChange: (year: number, month: number) => void;
  selectedDate?: string; onSelectDate: (date: string | undefined) => void;
}) {
  const parsed = parseMonthParam(monthParam);
  const now = new Date();
  const nowKey = now.getFullYear() * 12 + (now.getMonth() + 1);
  // 지난 달은 아직 수령하지 않은(배송이 오래 걸리는) 품목이 남아 있는 달까지만 볼 수 있게 한다.
  const oldestPending = getUpcomingShipments()[0]?.expectedShipDate;
  const oldestKey = oldestPending ? Math.min(nowKey, oldestPending.getFullYear() * 12 + oldestPending.getMonth() + 1) : nowKey;
  const { year, month } = parsed.year * 12 + parsed.month < oldestKey
    ? { year: now.getFullYear(), month: now.getMonth() + 1 }
    : parsed;
  const currentMonthParam = monthParamString(year, month);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const canGoPrev = prev.year * 12 + prev.month >= oldestKey;
  const carousel = useRef<MonthCarouselHandle>(null);

  // 날짜를 누르면 다른 화면으로 넘어가지 않고 달력 아래에 그날 품목을 펼친다.
  const selected = selectedDate?.startsWith(`${currentMonthParam}-`) ? selectedDate : undefined;
  const panelRef = useRef<HTMLElement>(null);
  const pickedByTap = useRef(false);
  useEffect(() => {
    // 상세에서 돌아와 다시 열릴 때는 스크롤 복원에 맡기고, 직접 눌렀을 때만 펼친 목록이 보이게 내린다.
    if (!selected || !pickedByTap.current) return;
    pickedByTap.current = false;
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  function toggleDate(date: string) {
    pickedByTap.current = date !== selected;
    onSelectDate(date === selected ? undefined : date);
  }
  const panel = (target: { year: number; month: number }) => ({
    key: monthParamString(target.year, target.month),
    node: <CalendarMonth year={target.year} month={target.month} />,
  });

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <button type="button" disabled={!canGoPrev} onClick={() => carousel.current?.go("prev")}
          className={canGoPrev ? linkClass : "inline-flex min-h-11 items-center text-sm text-neutral-300 dark:text-neutral-700"}>
          ← 이전달
        </button>
        <p className="font-medium">
          {year}년 {month}월
        </p>
        <button type="button" onClick={() => carousel.current?.go("next")} className={linkClass}>
          다음달 →
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-medium text-neutral-500">
        {WEEKDAYS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      {/* 날짜 칸부터 아래는 좌우로 밀어 이웃한 달로 이어서 넘길 수 있다. */}
      <MonthCarousel ref={carousel} label={`${year}년 ${month}월 달력`}
        prev={canGoPrev ? panel(prev) : null}
        current={{ key: currentMonthParam, node: (
          <CalendarMonth year={year} month={month} selected={selected} onToggleDate={toggleDate}
            onClose={() => onSelectDate(undefined)} panelRef={panelRef} />
        ) }}
        next={panel(next)}
        onPrev={() => onMonthChange(prev.year, prev.month)}
        onNext={() => onMonthChange(next.year, next.month)} />
    </>
  );
}

function CalendarMonth({ year, month, selected, onToggleDate, onClose, panelRef }: {
  year: number; month: number; selected?: string;
  onToggleDate?: (date: string) => void; onClose?: () => void; panelRef?: React.Ref<HTMLElement>;
}) {
  const now = new Date();
  const allItems = getShipmentsInMonth(year, month);
  // 월 단위로만 아는 품목은 특정 날짜 칸에 넣을 수 없으니 달력 밑에 따로 보여준다.
  const items = allItems.filter((item) => !item.shipDateApprox);
  const approxItems = allItems.filter((item) => item.shipDateApprox);
  const itemsByDay = new Map<number, typeof items>();
  for (const item of items) {
    const day = item.expectedShipDate!.getDate();
    if (!itemsByDay.has(day)) itemsByDay.set(day, []);
    itemsByDay.get(day)!.push(item);
  }
  const weeks = getMonthGrid(year, month);
  const isCurrentMonth = now.getFullYear() === year && now.getMonth() + 1 === month;
  const selectedItems = selected ? getShipmentsOnDate(selected) : [];

  return (
    <>
      <div className="flex flex-col gap-1">
        {weeks.map((week, i) => (
          <div key={i} className="grid grid-cols-7 gap-1">
            {week.map((day, j) => {
              const dayItems = day ? (itemsByDay.get(day) ?? []) : [];
              const isToday = isCurrentMonth && day === now.getDate();
              const dateStr = day
                ? `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
                : null;
              const isSelected = !!dateStr && dateStr === selected;

              return (
                <div
                  key={j}
                  className={`min-h-16 min-w-0 rounded-md border text-xs ${
                    isSelected ? "border-accent bg-accent-soft" : day ? "border-neutral-200 dark:border-neutral-800" : "border-transparent"
                  } ${isToday ? "ring-2 ring-accent" : ""} ${dayItems.length > 0 ? "" : "p-1"}`}
                >
                  {day && (
                    dayItems.length > 0 ? (
                      <button type="button" aria-pressed={isSelected} aria-label={`${month}월 ${day}일 발송 ${dayItems.length}개`}
                        onClick={() => onToggleDate?.(dateStr!)} className="block h-full w-full p-1 text-left">
                        <p className={`mb-1 underline ${isSelected ? "font-bold text-accent-ink" : "text-neutral-500"}`}>{day}</p>
                        <div className="flex flex-col gap-0.5">
                          {dayItems.slice(0, 3).map((item) => (
                            <span
                              key={item.id}
                              className="truncate rounded bg-chip-wait-bg px-1 py-0.5 text-chip-wait-ink"
                            >
                              {item.character}
                            </span>
                          ))}
                          {dayItems.length > 3 && (
                            <span className="text-neutral-500">+{dayItems.length - 3}개</span>
                          )}
                        </div>
                      </button>
                    ) : (
                      <p className="mb-1 text-neutral-500">{day}</p>
                    )
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {selected && (
        <section ref={panelRef} aria-label={`${month}월 ${Number(selected.slice(8))}일 발송 예정`} className="mt-4 scroll-mb-24 rounded-2xl bg-accent-soft p-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="font-semibold text-accent-ink">{month}월 {Number(selected.slice(8))}일 발송 예정 · {selectedItems.length}개</h2>
            <button type="button" onClick={onClose} className={linkClass}>닫기</button>
          </div>
          <ul className="flex flex-col gap-2">
            {selectedItems.map((item) => (
              <li key={item.id}>
                <ItemCardWithDelivery {...item} href={itemHref(item.id, dayHref(selected))}
                  className="block rounded-2xl border border-line bg-surface shadow-card p-3" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {approxItems.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-neutral-500">{month}월 중 발송 예정 (날짜 미정)</p>
          <ul className="flex flex-col gap-2">
            {approxItems.map((item) => (
              <li key={item.id}>
                <ItemCardWithDelivery {...item} href={itemHref(item.id, monthHref(year, month))}
                  className="block rounded-2xl border border-line bg-surface shadow-card p-3" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

 function ListView() {
  const items = getUpcomingShipments();

  if (items.length === 0) {
    return <EmptyState>발송 예정인 품목이 없습니다.</EmptyState>;
  }

  // 월 단위로만 아는 품목은 같은 날(그 달 1일)에 잡힌 특정일 품목과 한 그룹으로 묶이지 않도록
  // 키를 따로 둔다. getUpcomingShipments가 이미 "같은 달이면 월 단위 품목이 먼저" 순으로
  // 정렬해뒀으므로, 그룹 순서도 자연스럽게 요구사항대로 나온다.
  const dateMap = new Map<string, typeof items>();
  for (const item of items) {
    const key = item.shipDateApprox
      ? `approx-${item.expectedShipDate!.getFullYear()}-${item.expectedShipDate!.getMonth()}`
      : `exact-${item.expectedShipDate!.toISOString().slice(0, 10)}`;
    if (!dateMap.has(key)) dateMap.set(key, []);
    dateMap.get(key)!.push(item);
  }
  const dateGroups = [...dateMap.entries()];

  return (
    <div className="flex flex-col gap-6">
      {dateGroups.map(([key, groupItems]) => (
        <div key={key}>
          <h2 className="mb-2 text-base font-medium text-neutral-500">
            {groupItems[0].shipDateApprox
              ? `${formatShipDateLabel(groupItems[0].expectedShipDate!, true)} 중`
              : formatDate(groupItems[0].expectedShipDate!)}
          </h2>
          <ul className="flex flex-col gap-2">
            {groupItems.map((item) => (
              <li key={item.id}>
                <ItemCardWithDelivery {...item} href={itemHref(item.id, "/shipments?view=list")}
                  className="block rounded-2xl border border-line bg-surface shadow-card p-3" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
