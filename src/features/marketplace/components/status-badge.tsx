import {
  Ban,
  CircleCheck,
  Clock,
  PackageX,
  PencilLine,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/shared/utils/cn";
import type { OfferStatus, SellerStatus } from "../types/marketplace";

const TONES = {
  good: "border-transparent bg-accent text-accent-foreground",
  neutral: "border-transparent bg-secondary text-secondary-foreground",
  problem: "border-destructive bg-card text-destructive",
};
export type Tone = keyof typeof TONES;

/** A status as icon and words, so it never depends on colour alone. */
export function Badge({
  icon: Icon,
  tone = "neutral",
  children,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
      )}
    >
      {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" />}
      {children}
    </span>
  );
}

type Look = { label: string; icon: LucideIcon; tone: Tone };

export const OFFER_STATUS: Record<OfferStatus, Look> = {
  draft: { label: "Draft", icon: PencilLine, tone: "neutral" },
  pending: { label: "In review", icon: Clock, tone: "neutral" },
  active: { label: "Live", icon: CircleCheck, tone: "good" },
  rejected: { label: "Needs changes", icon: TriangleAlert, tone: "problem" },
  blocked: { label: "Blocked", icon: Ban, tone: "problem" },
  removed: { label: "Removed", icon: Ban, tone: "neutral" },
};

export const SHOP_STATUS: Record<SellerStatus, Look> = {
  pending: { label: "Waiting for approval", icon: Clock, tone: "neutral" },
  active: { label: "Active", icon: CircleCheck, tone: "good" },
  suspended: { label: "Suspended", icon: Ban, tone: "problem" },
  terminated: { label: "Closed", icon: Ban, tone: "neutral" },
};

export function StatusBadge({ look }: { look: Look }) {
  return (
    <Badge icon={look.icon} tone={look.tone}>
      {look.label}
    </Badge>
  );
}

export const SoldOutBadge = () => (
  <Badge icon={PackageX} tone="problem">
    Sold out
  </Badge>
);
