"use client";

import { useState } from "react";
import { addDays, format } from "date-fns";
import {
  BasePopover,
  Button,
  DateField,
  SchedulePopover,
  TimeField,
  TimezoneNote,
} from "@repo/ui/client";
import {
  formatWithTimeZone,
  scheduledAtFromPicker,
} from "@/lib/campaigns/campaign-schedule";

export function ScheduleCampaignButton({
  disabled,
  onSchedule,
}: {
  disabled: boolean;
  /** Resolves to false when the campaign wasn't scheduled, which keeps the pop-up open. */
  onSchedule: (scheduledAt: Date) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string>();
  const [today] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [date, setDate] = useState(() =>
    format(addDays(new Date(), 1), "yyyy-MM-dd"),
  );
  const [time, setTime] = useState("09:00");
  const scheduledAt = scheduledAtFromPicker(date, time);

  async function handleSchedule() {
    if (scheduledAt.getTime() <= Date.now()) {
      setError("Choose a time in the future.");
      return;
    }

    setError(undefined);
    setIsPending(true);
    const isScheduled = await onSchedule(scheduledAt);
    setIsPending(false);
    setOpen(!isScheduled);
  }

  return (
    <BasePopover.Root
      open={open}
      onOpenChange={(next) => {
        if (!isPending) {
          setOpen(next);
          setError(undefined);
        }
      }}
    >
      <BasePopover.Trigger
        disabled={disabled}
        render={<Button variant="secondary">Schedule</Button>}
      />
      <BasePopover.Portal>
        <BasePopover.Positioner align="end" sideOffset={6} className="z-50">
          <BasePopover.Popup
            aria-label="Schedule send"
            className="rounded-lg shadow-lg outline-none"
          >
            <SchedulePopover
              error={error}
              loading={isPending}
              timezone={
                <TimezoneNote>
                  Sends {formatWithTimeZone(scheduledAt)}
                </TimezoneNote>
              }
              onCancel={() => setOpen(false)}
              onSchedule={() => void handleSchedule()}
            >
              <DateField
                value={date}
                today={today}
                minDate={today}
                onValueChange={setDate}
                disabled={isPending}
                className="min-w-0 flex-1"
              />
              <TimeField
                value={time}
                onValueChange={setTime}
                disabled={isPending}
                className="w-[124px] shrink-0"
              />
            </SchedulePopover>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
