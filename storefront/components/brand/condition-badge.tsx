import { CONDITION_LABEL, type Condition } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * New / Foreign used / Refurbished.
 *
 * This is the first thing a buyer of used hardware looks for, so it is a
 * first-class component with semantic tokens rather than an ad-hoc badge colour
 * chosen per screen. The Behance reference has no equivalent — it sells new
 * stock — so this is ours (DESIGN.md §4).
 *
 * Colour alone never carries the meaning: the label is always rendered.
 */
export function ConditionBadge({
  condition,
  className,
  size = "default",
}: {
  condition: Condition;
  className?: string;
  size?: "default" | "sm";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border font-semibold whitespace-nowrap",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        TONE[condition],
        className,
      )}
    >
      {CONDITION_LABEL[condition]}
    </span>
  );
}

const TONE: Record<Condition, string> = {
  open_box: "border-[#825e24] bg-[#825e24] text-white",
  new: "border-primary bg-primary text-primary-foreground",
  foreign_used: "border-[#325846] bg-[#325846] text-white",
  refurbished: "border-[#6b5641] bg-[#6b5641] text-white",
};
