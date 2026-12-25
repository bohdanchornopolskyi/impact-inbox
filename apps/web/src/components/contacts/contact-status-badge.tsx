import type { ListMemberData } from "@repo/shared";
import { Badge } from "@repo/ui/client";

type ContactStatusBadgeProps = {
  status?: ListMemberData["status"];
  suppressed?: boolean;
  globallyUnsubscribed?: boolean;
};

export function ContactStatusBadge({
  status,
  suppressed,
  globallyUnsubscribed,
}: ContactStatusBadgeProps) {
  if (suppressed) {
    return <Badge tone="danger">Suppressed</Badge>;
  }

  if (globallyUnsubscribed) {
    return <Badge>Unsubscribed from all</Badge>;
  }

  if (status === "subscribed") {
    return <Badge tone="success">Subscribed</Badge>;
  }

  if (status === "pending") {
    return <Badge tone="warning">Pending</Badge>;
  }

  if (status === "unsubscribed") {
    return <Badge>Unsubscribed</Badge>;
  }

  return null;
}
