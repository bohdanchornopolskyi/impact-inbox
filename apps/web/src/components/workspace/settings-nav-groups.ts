import {
  Blocks,
  Palette,
  Send,
  SlidersHorizontal,
  Users,
} from "lucide-react";

export const SETTINGS_NAV_ITEMS = [
  { group: "Workspace", value: "general", label: "General", icon: SlidersHorizontal },
  { group: "Workspace", value: "brand", label: "Brand", icon: Palette },
  { group: "Workspace", value: "members", label: "Members", icon: Users },
  { group: "Sending", value: "send-providers", label: "Send providers", icon: Send },
  { group: "Platform", value: "modules", label: "Modules", icon: Blocks },
] as const;

export type SettingsTab = (typeof SETTINGS_NAV_ITEMS)[number]["value"];

type SettingsGroupTitle = (typeof SETTINGS_NAV_ITEMS)[number]["group"];

const SETTINGS_GROUP_TITLES = [
  "Workspace",
  "Sending",
  "Platform",
] as const satisfies readonly SettingsGroupTitle[];

export const SETTINGS_NAV_GROUPS = SETTINGS_GROUP_TITLES.map((title) => ({
  title,
  items: SETTINGS_NAV_ITEMS.filter((item) => item.group === title),
}));

export function isSettingsTab(value: string | null): value is SettingsTab {
  return SETTINGS_NAV_ITEMS.some((item) => item.value === value);
}
