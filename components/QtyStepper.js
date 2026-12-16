"use client";

import { MinusIcon, PlusIcon } from "./Icons";
import { useT } from "@/lib/i18n/client";

export default function QtyStepper({ value, onChange, min = 1, max = 20 }) {
  const t = useT();
  return (
    <div className="qty-stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label={t("Diminuer")}>
        <MinusIcon />
      </button>
      <span>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={t("Augmenter")}>
        <PlusIcon />
      </button>
    </div>
  );
}
