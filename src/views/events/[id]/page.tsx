import { LocalForm } from "@/components/local-form";
import Link from "@/lib/local/navigation";
import { notFound } from "@/lib/local/navigation";
import { getEvent, getItemOptions, effectiveChecklistAmount } from "@/lib/events";
import { addChecklistItem, deleteChecklistItem, toggleChecklistItem, renameBooth } from "@/lib/actions/events";
import { BackButton } from "@/components/back-button";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { ChecklistItemForm } from "@/components/checklist-item-form";
import { EditBoothForm } from "@/components/edit-booth-form";
import { itemHref } from "@/lib/nav";
import { won } from "@/lib/money";
import { EmptyState, buttonClass } from "@/components/ui";
import { formatDate } from "@/lib/dday";
import { KeepAwakeToggle } from "@/components/keep-awake-toggle";
import { askConfirm } from "@/components/confirm-dialog";

export default  function EventDetailPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const [event, itemOptions] = [getEvent(id), getItemOptions()] as const;

  if (!event) notFound();

  const boothMap = new Map<string, typeof event.entries>();
  for (const entry of event.entries) {
    if (!boothMap.has(entry.booth)) boothMap.set(entry.booth, []);
    boothMap.get(entry.booth)!.push(entry);
  }
  const boothGroups = [...boothMap.entries()];

  const from = `/events/${id}`;

  return (
    <div className="box-border mx-auto w-full max-w-xl overflow-x-hidden p-6">
      <BackButton href="/events" />
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="mb-1 text-xl font-semibold">{event.name}</h1>
          <p className="text-sm text-neutral-500">
            {event.date ? formatDate(event.date) : "날짜 미정"}
          </p>
        </div>
        <KeepAwakeToggle />
      </div>

      <ChecklistItemForm
        action={addChecklistItem.bind(null, event.id)}
        itemOptions={itemOptions.map((item) => ({ ...item, price: Number(item.price) }))}
      />

      {boothGroups.length === 0 ? (
        <EmptyState>아직 등록한 항목이 없습니다.</EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {boothGroups.map(([booth, entries]) => {
            const boothTotal = entries.reduce((sum, e) => sum + effectiveChecklistAmount(e), 0);
            const boothDue = entries
              .filter((e) => e.type === "PURCHASE")
              .reduce((sum, e) => sum + effectiveChecklistAmount(e), 0);
            return (
            <div key={booth} className="rounded-2xl border border-line bg-surface p-4 shadow-card">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-lg font-semibold">{booth}</h2>
                <EditBoothForm currentName={booth} action={renameBooth.bind(null, event.id, booth)} />
              </div>
              {(boothTotal > 0 || boothDue > 0) && (
                <p className="mb-2 text-xs text-neutral-500">
                  {boothTotal > 0 && `부스 합계 ${won(boothTotal)}`}
                  {boothTotal > 0 && boothDue > 0 && " · "}
                  {boothDue > 0 && `낼 돈 ${won(boothDue)}`}
                </p>
              )}
              <ul className="flex flex-col gap-2">
                {entries.map((entry) => {
                  // 품목과 연결된 항목은 등록 당시 저장해둔 값이 아니라, 그 품목의 최신 이름/가격/
                  // 수량을 그대로 보여준다(품목을 나중에 수정하면 체크리스트도 같이 바뀌도록).
                  const label = entry.item
                    ? `${entry.item.genre} · ${entry.item.character} · ${entry.item.detail}`
                    : entry.label;
                  const price = entry.item ? Number(entry.item.price) : Number(entry.price);
                  const quantity = entry.item ? entry.item.quantity : entry.quantity;
                  return (
                  <li
                    key={entry.id}
                    className={`flex items-start gap-2 rounded-xl border border-line bg-background p-2 ${
                      entry.checked ? "opacity-50" : ""
                    }`}
                  >
                    <LocalForm action={async () => {
                      const askDelivery = !entry.checked && entry.type === "PICKUP" && entry.item && !entry.item.isPhysical;
                      await toggleChecklistItem(entry.id, Boolean(askDelivery) && await askConfirm("연결된 품목도 수령 확인할까요? 확인하면 품목이 현물 보유 상태로 바뀝니다.", { confirmLabel: "수령 확인", cancelLabel: "체크만 하기" }));
                    }}>
                      <button
                        type="submit"
                        className="flex h-11 w-11 items-center justify-center text-2xl leading-none"
                        aria-label="완료 체크"
                      >
                        {entry.checked ? "☑" : "☐"}
                      </button>
                    </LocalForm>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs font-medium ${
                            entry.type === "PICKUP"
                              ? "bg-chip-wait-bg text-chip-wait-ink"
                              : "bg-chip-ship-bg text-chip-ship-ink"
                          }`}
                        >
                          {entry.type === "PICKUP" ? "수령" : "구매"}
                        </span>
                        {entry.item && (
                          <Link
                            href={itemHref(entry.item.id, from)}
                            className="inline-flex min-h-11 shrink-0 items-center text-xs text-accent-ink underline"
                          >
                            상세보기 →
                          </Link>
                        )}
                        {!entry.item && entry.type === "PURCHASE" && (
                          <Link
                            href={`/items/new?entry=${encodeURIComponent(entry.id)}`}
                            className="inline-flex min-h-11 shrink-0 items-center text-xs text-accent-ink underline"
                          >
                            품목으로 등록 →
                          </Link>
                        )}
                      </div>
                      <p className={`mt-1 text-sm ${entry.checked ? "line-through" : ""}`}>{label}</p>
                      {price > 0 && (
                        <p className="mt-0.5 text-xs text-neutral-500">
                          <span className="whitespace-nowrap">{won(price)} × {quantity}개</span>{" "}
                          <span className="whitespace-nowrap">= {won(price * quantity)}</span>
                        </p>
                      )}
                    </div>
                    <LocalForm action={deleteChecklistItem.bind(null, entry.id)}>
                      <ConfirmSubmitButton
                        confirmMessage="이 항목을 삭제할까요?"
                        className={buttonClass("dangerGhost")}
                      >
                        삭제
                      </ConfirmSubmitButton>
                    </LocalForm>
                  </li>
                  );
                })}
              </ul>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
