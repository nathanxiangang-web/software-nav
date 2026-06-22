import { cn } from "@/lib/utils";

export function IconBadge({
  label,
  color,
  className
}: {
  label: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] text-sm font-bold text-white shadow-sm",
        className
      )}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {label.slice(0, 2)}
    </span>
  );
}

