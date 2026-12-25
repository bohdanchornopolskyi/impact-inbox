import { Check, Circle, CircleDashed } from "lucide-react";
import {
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/client";
import type {
  ChecklistItem,
  ChecklistStatus,
} from "@/lib/campaigns/campaign-state";

const STATUS_VIEW: Record<
  ChecklistStatus,
  { Icon: typeof Check; iconClass: string; text: string }
> = {
  done: { Icon: Check, iconClass: "text-success-700", text: "Done" },
  missing: { Icon: Circle, iconClass: "text-warning-700", text: "Missing" },
  unknown: {
    Icon: CircleDashed,
    iconClass: "text-text-3",
    text: "Not checked yet",
  },
};

function summary(items: ChecklistItem[]) {
  const missing = items.filter((item) => item.status === "missing").length;
  if (missing > 0) {
    return missing === 1
      ? "1 thing left before you can send."
      : `${missing} things left before you can send.`;
  }
  return items.some((item) => item.status === "unknown")
    ? "The rest is checked when you send."
    : "Ready to send.";
}

export function CampaignChecklist({ items }: { items: ChecklistItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Before you send</CardTitle>
        <CardDescription role="status">{summary(items)}</CardDescription>
      </CardHeader>
      <CardBody>
        <ul className="flex flex-col gap-2">
          {items.map(({ key, label, status }) => {
            const { Icon, iconClass, text } = STATUS_VIEW[status];
            return (
              <li
                key={key}
                className="flex items-center gap-2 text-sm text-text-2"
              >
                <Icon
                  className={`size-icon-sm shrink-0 ${iconClass}`}
                  strokeWidth={2}
                  aria-hidden
                />
                <span>{label}</span>
                <span className="ml-auto text-xs text-text-3">{text}</span>
              </li>
            );
          })}
        </ul>
      </CardBody>
    </Card>
  );
}
