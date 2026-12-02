import { BadgeCheck, Check, Sparkles, Star } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { type BadgeDef } from "@/lib/fixtures";
import { cn } from "@/lib/utils";

function BadgeMark({ variant, color }: { variant?: string; color: string }) {
  const iconClass = "size-3.5 shrink-0";
  if (variant === "custom")
    return (
      <Sparkles className={iconClass} style={{ color }} aria-hidden="true" />
    );
  if (variant === "supporter")
    return (
      <Star
        className={iconClass}
        style={{ color }}
        fill={color}
        aria-hidden="true"
      />
    );
  if (variant === "boxed-checkmark") {
    return (
      <span
        className="grid size-4 shrink-0 place-items-center rounded-[4px] border"
        style={{
          color,
          borderColor: `${color}88`,
          backgroundColor: `${color}18`,
        }}
      >
        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  return (
    <BadgeCheck className={iconClass} style={{ color }} aria-hidden="true" />
  );
}

export function BadgeRow({
  ids,
  definitions,
  max,
  className,
  compact,
}: {
  ids: string[];
  definitions?: BadgeDef[];
  max?: number;
  className?: string;
  compact?: boolean;
}) {
  const available = new Map(
    (definitions ?? []).map((badge) => [badge.id, badge]),
  );
  const list = (max ? ids.slice(0, max) : ids).flatMap((id) => {
    const badge = available.get(id);
    return badge ? [badge] : [];
  });

  if (!list.length) return null;

  return (
    <ul
      className={cn("flex flex-wrap items-center gap-1.5", className)}
      aria-label="Badges"
    >
      {list.map((badge) => (
        <li key={badge.id}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                data-variant={badge.variant ?? "checkmark"}
                className={cn(
                  "inline-flex items-center gap-1.5 border font-medium outline-none transition-all hover:-translate-y-px hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring",
                  badge.variant === "boxed-checkmark"
                    ? "rounded-md"
                    : badge.variant === "custom"
                      ? "rounded-lg"
                      : "rounded-full",
                  "border-white/[0.09] bg-white/[0.045] text-text-2",
                  compact
                    ? "min-h-5 px-1.5 py-0.5 text-[10px]"
                    : "min-h-6 px-2 py-1 text-[11px]",
                )}
                style={{
                  borderColor: `${badge.color}55`,
                  backgroundColor: `${badge.color}0D`,
                }}
              >
                {badge.imageUrl ? (
                  <img
                    src={badge.imageUrl}
                    alt=""
                    className="size-4 shrink-0 rounded-sm object-contain"
                  />
                ) : (
                  <BadgeMark variant={badge.variant} color={badge.color} />
                )}
                <span>{badge.name}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent className="border border-black/10 bg-white text-black shadow-xl">
              <span className="block font-semibold text-black">
                {badge.name}
              </span>
              {badge.tooltip && (
                <span className="mt-0.5 block text-black/70">
                  {badge.tooltip}
                </span>
              )}
            </TooltipContent>
          </Tooltip>
        </li>
      ))}
    </ul>
  );
}
