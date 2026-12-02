"use client";

import { ItemBudgetPreview } from "./item-budget-preview";
import { todayString } from "@/lib/budget";
import { LocalImage } from "@/components/local-image";

import { LocalForm } from "@/components/local-form";

import { useLayoutEffect, useRef, useState } from "react";
import type { ItemDraftValues } from "@/lib/local/item-draft";
import { NumberInput } from "@/components/number-input";
import { ClearableDateInput } from "@/components/clearable-date-input";
import { ImageCropInput } from "@/components/image-crop-input";
import { ShipDateInput } from "@/components/ship-date-input";
import type { GenreCatalogEntry, ItemTypeCatalogEntry } from "@/lib/catalog";
import { buttonClass, inputClass, cardClass } from "@/components/ui";
import { ManwonInput } from "@/components/manwon-input";

export type ItemFormDefaults = {
  genre: string;
  character: string;
  series: string;
  itemType: string;
  detail: string;
  quantity: number;
  price: string;
  purchasedAt: string;
  shippingFee: string;
  hasOverseasShipping: boolean;
  maker: string;
  organizer: string;
  isPhysical: boolean;
  expectedShipDate: string;
  expectedShipMonth: string;
  shipDateApprox: boolean;
  purchaseLink: string;
  memo: string;
  holdPlan?: string;
  expectedSalePrice?: string;
  imageUrl: string | null;
};


const holdPlanOptions = [
  { value: "", label: "미정" },
  { value: "sell", label: "판매 예정" },
  { value: "keep", label: "소장" },
];

const pickerButtonClass = (selected: boolean) =>
  `min-h-9 rounded-full border px-3.5 py-1.5 text-sm ${
    selected
      ? "border-accent bg-accent font-semibold text-on-accent"
      : "border-line bg-surface"
  }`;

// 카탈로그에 있는 값은 버튼으로 고르고, 없는 값이면(또는 "+ 직접 입력"을 누르면) 텍스트로 새로 입력한다.
// 필수가 아닌 필드는(required=false) 이미 선택된 버튼을 다시 누르면 선택이 해제된다.
function PickerField({
  label,
  name,
  options,
  value,
  onChange,
  required = true,
}: {
  label: string;
  name: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  const [customMode, setCustomMode] = useState(Boolean(value) && !options.includes(value));

  return (
    <div className="flex flex-col gap-2 text-sm">
      <span className="font-medium">{label}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              if (!required && !customMode && value === option) {
                onChange("");
                return;
              }
              setCustomMode(false);
              onChange(option);
            }}
            className={pickerButtonClass(!customMode && value === option)}
          >
            {option}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setCustomMode(true);
            onChange("");
          }}
          className={`rounded-full border border-dashed px-3 py-1.5 text-sm ${
            customMode ? "border-neutral-900 dark:border-neutral-100" : "border-neutral-400 text-neutral-500 dark:border-neutral-600"
          }`}
        >
          + 직접 입력
        </button>
      </div>
      {customMode && (
        <input
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={`${label} 직접 입력`}
          className={inputClass}
        />
      )}
      <input type="hidden" name={name} value={value} />
    </div>
  );
}

export function ItemForm({
  action,
  genreCatalog,
  itemTypeCatalog,
  defaultValues,
  itemId,
  sameAsItemId,
  checklistEntryId,
  initialImage,
  onDraftChange,
}: {
  action: (formData: FormData) => void | Promise<unknown>;
  genreCatalog: GenreCatalogEntry[];
  itemTypeCatalog: ItemTypeCatalogEntry[];
  defaultValues?: Partial<ItemFormDefaults>;
  itemId?: string;
  sameAsItemId?: string;
  checklistEntryId?: string;
  initialImage?: File | null;
  onDraftChange?: (values: ItemDraftValues, image: File | null) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [draftImage, setDraftImage] = useState<File | null>(initialImage ?? null);
  const [, rerenderDraft] = useState(0);
  function captureDraft() {
    if (!onDraftChange || !formRef.current) return;
    const form = new FormData(formRef.current);
    const text = (name: string) => String(form.get(name) ?? "");
    onDraftChange({
      genre: text("genre"), character: text("character"), series: text("series"), itemType: text("itemType"),
      detail: text("detail"), quantity: Number(text("quantity")) || 1, price: text("price"),
      purchasedAt: text("purchasedAt"), shippingFee: text("shippingFee"),
      hasOverseasShipping: form.get("hasOverseasShipping") === "on", maker: text("maker"), organizer: text("organizer"),
      isPhysical: form.get("isPhysical") === "on", expectedShipDate: text("expectedShipDate"), expectedShipMonth: text("expectedShipMonth"),
      shipDateApprox: text("shipDateApprox") === "true", purchaseLink: text("purchaseLink"), memo: text("memo"),
      holdPlan: text("holdPlan"), expectedSalePrice: text("expectedSalePrice"),
    }, draftImage);
  }
  // React로 바뀐 숨김 필드와 수량 버튼도 DOM 갱신 후의 값을 저장한다.
  useLayoutEffect(() => { captureDraft(); });
  const [price, setPrice] = useState(defaultValues?.price ?? "");
  const [shippingFee, setShippingFee] = useState(defaultValues?.shippingFee ?? "0");
  const [purchasedAt, setPurchasedAt] = useState(defaultValues?.purchasedAt ?? todayString());
  const [quantity, setQuantity] = useState(defaultValues?.quantity ?? 1);
  const [isPhysical, setIsPhysical] = useState(defaultValues?.isPhysical ?? false);
  const [holdPlan, setHoldPlan] = useState(defaultValues?.holdPlan ?? "");
  const [genre, setGenre] = useState(defaultValues?.genre ?? "");
  const [character, setCharacter] = useState(defaultValues?.character ?? "");
  const [series, setSeries] = useState(defaultValues?.series ?? "");
  const [itemType, setItemType] = useState(defaultValues?.itemType ?? "");

  const selectedGenre = genreCatalog.find((g) => g.name === genre);
  const genreOptions = genreCatalog.map((g) => g.name);
  const characterOptions = selectedGenre?.characters.map((c) => c.name) ?? [];
  const seriesOptions = selectedGenre?.characters.find((c) => c.name === character)?.series.map((s) => s.name) ?? [];
  const itemTypeOptions = itemTypeCatalog.map((t) => t.name);

  // 장르가 바뀌면 그 장르에 속하지 않는 캐릭터/시리즈/제작자/공구자 선택은 의미가 없어지므로 초기화한다.
  function handleGenreChange(next: string) {
    setGenre(next);
    setCharacter("");
    setSeries("");
  }
  // 캐릭터가 바뀌면 그 캐릭터에 속하지 않는 시리즈 선택도 초기화한다.
  function handleCharacterChange(next: string) {
    setCharacter(next);
    setSeries("");
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (!genre.trim() || !character.trim() || !itemType.trim()) {
      e.preventDefault();
      window.alert("장르, 캐릭터, 물품 종류를 입력해주세요.");
    }
  }

  return (
    <LocalForm formRef={formRef} onInput={captureDraft} action={async form => {
      if (draftImage) form.set("image", draftImage);
      await action(form);
    }} onSubmit={handleSubmit} className="flex flex-col gap-4">
      {sameAsItemId && <input type="hidden" name="sameAsItemId" value={sameAsItemId} />}
      {checklistEntryId && <input type="hidden" name="checklistEntryId" value={checklistEntryId} />}
      <FormSection title="물품">
        <div className="flex flex-col gap-2 text-sm">
          <span className="font-medium">사진 (선택)</span>
          {defaultValues?.imageUrl && (
            <div className="flex items-center gap-3">
              <LocalImage src={defaultValues.imageUrl} alt="" className="h-24 w-24 rounded-md object-cover" />
              <label className="flex items-center gap-2 text-neutral-500">
                <input type="checkbox" name="removeImage" className="h-5 w-5" />
                {sameAsItemId ? "이 사진 사용 안 함" : "사진 삭제"}
              </label>
            </div>
          )}
          <ImageCropInput name="image" initialFile={initialImage} onFileChange={setDraftImage} />
        </div>

        <PickerField label="장르" name="genre" options={genreOptions} value={genre} onChange={handleGenreChange} />
        <PickerField
          label="캐릭터"
          name="character"
          options={characterOptions}
          value={character}
          onChange={handleCharacterChange}
        />
        <PickerField
          label="시리즈 (선택)"
          name="series"
          options={seriesOptions}
          value={series}
          onChange={setSeries}
          required={false}
        />
        <PickerField
          label="물품 종류"
          name="itemType"
          options={itemTypeOptions}
          value={itemType}
          onChange={setItemType}
        />

        <Field label="물품 세부사항">
          <input
            name="detail"
            defaultValue={defaultValues?.detail}
            required
            className={inputClass}
          />
        </Field>

      </FormSection>

      <FormSection title="구매">
        <Field label="구매일">
          <ClearableDateInput
            name="purchasedAt"
            defaultValue={defaultValues?.purchasedAt ?? todayString()}
            onValueChange={setPurchasedAt}
            className={inputClass}
          />
        </Field>

        <div className="flex flex-col gap-1 text-sm">
          <span className="font-medium">수량</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="flex h-11 w-11 items-center justify-center rounded-md border border-neutral-300 text-lg dark:border-neutral-700"
            >
              −
            </button>
            <NumberInput
              name="quantity"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              className={`${inputClass} w-20 text-center`}
            />
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              className="flex h-11 w-11 items-center justify-center rounded-md border border-neutral-300 text-lg dark:border-neutral-700"
            >
              +
            </button>
          </div>
        </div>

        <Field label="단가 (만원)">
          <ManwonInput
            name="price"
            value={price}
            onChange={event => setPrice(event.target.value)}
            required
            className={inputClass}
          />
        </Field>

        <Field label="구매처 링크 (선택)">
          <input
            name="purchaseLink"
            type="url"
            placeholder="https://..."
            defaultValue={defaultValues?.purchaseLink}
            className={inputClass}
          />
        </Field>

        {/* 사람마다 달라 선택지가 쌓이기만 해서 버튼 없이 직접 입력한다. */}
        <Field label="제작한 사람 (선택)">
          <input name="maker" defaultValue={defaultValues?.maker} className={inputClass} />
        </Field>

        <Field label="공구 개최한 사람 (선택)">
          <input name="organizer" defaultValue={defaultValues?.organizer} className={inputClass} />
        </Field>

        <div role="group" aria-label="보유 계획" className="flex flex-col gap-2 text-sm">
          <span className="font-medium">보유 계획</span>
          <div className="flex flex-wrap gap-2">
            {holdPlanOptions.map((option) => (
              <button key={option.value} type="button" aria-pressed={holdPlan === option.value}
                onClick={() => setHoldPlan(option.value)} className={pickerButtonClass(holdPlan === option.value)}>
                {option.label}
              </button>
            ))}
          </div>
          <input type="hidden" name="holdPlan" value={holdPlan} />
        </div>

        {holdPlan === "sell" && (
          <Field label="예상 판매가 (1개, 만원)">
            <ManwonInput name="expectedSalePrice" defaultValue={defaultValues?.expectedSalePrice} className={inputClass} />
          </Field>
        )}

      </FormSection>

      <FormSection title="배송">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="hasOverseasShipping"
            defaultChecked={defaultValues?.hasOverseasShipping}
            className="h-5 w-5"
          />
          이후 배송비 계산 필요
        </label>

        <Field label="배송비 (만원)">
          {/* 자동 분배는 원 단위까지 정확하게 나누므로(1원 = 0.0001만원), 수기 입력도 같은 정밀도를 허용한다. */}
          <ManwonInput
            name="shippingFee"
            value={shippingFee}
            onChange={event => setShippingFee(event.target.value)}
            className={inputClass}
          />
        </Field>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isPhysical"
            checked={isPhysical}
            onChange={(e) => setIsPhysical(e.target.checked)}
            className="h-5 w-5"
          />
          현물로 보유 중
        </label>

        {!isPhysical && (
          <ShipDateInput
            defaultDate={defaultValues?.expectedShipDate}
            defaultMonth={defaultValues?.expectedShipMonth}
            defaultApprox={defaultValues?.shipDateApprox}
            onModeChange={() => rerenderDraft(value => value + 1)}
          />
        )}

      </FormSection>

      <FormSection title="메모">
        <Field label="메모 (선택)">
          <textarea
            name="memo"
            rows={3}
            defaultValue={defaultValues?.memo}
            className={`${inputClass} resize-y`}
          />
        </Field>

      </FormSection>

      <ItemBudgetPreview date={purchasedAt} price={price} quantity={quantity} shippingFee={shippingFee} itemId={itemId} />

      {/* 긴 폼을 끝까지 내리지 않아도 저장할 수 있게 탭바 바로 위에 붙여 둔다. */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-1 bg-background/90 px-1 py-2 backdrop-blur">
        <button
          type="submit"
          className={`w-full ${buttonClass()} min-h-12 text-base`}
        >
          저장
        </button>
      </div>
    </LocalForm>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

// 긴 등록 폼을 물품·구매·배송·메모 구역으로 나눠 지금 어디를 입력하는지 알 수 있게 한다.
function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`flex flex-col gap-4 ${cardClass}`}>
      <h2 className="text-base font-bold text-accent-ink">{title}</h2>
      {children}
    </section>
  );
}
