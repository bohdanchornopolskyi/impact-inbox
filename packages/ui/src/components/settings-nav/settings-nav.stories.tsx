import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Blocks,
  Palette,
  Send,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { SidebarItem } from "../sidebar-item/sidebar-item";
import {
  SettingsNav,
  SettingsNavGroup,
  SettingsNavHeader,
} from "./settings-nav";

const meta = {
  title: "Shell/Settings Nav",
  component: SettingsNav,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SettingsNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WorkspaceSettings: Story = {
  render: () => (
    <div className="flex h-180 bg-bg">
      <SettingsNav aria-label="Settings">
        <SettingsNavHeader title="Settings" subtitle="Bohdan's Workspace" />
        <SettingsNavGroup title="Workspace">
          <SidebarItem active icon={<SlidersHorizontal strokeWidth={1.5} />}>
            General
          </SidebarItem>
          <SidebarItem icon={<Palette strokeWidth={1.5} />}>Brand</SidebarItem>
          <SidebarItem icon={<Users strokeWidth={1.5} />}>Members</SidebarItem>
        </SettingsNavGroup>
        <SettingsNavGroup title="Sending">
          <SidebarItem icon={<Send strokeWidth={1.5} />}>Send providers</SidebarItem>
        </SettingsNavGroup>
        <SettingsNavGroup title="Platform">
          <SidebarItem icon={<Blocks strokeWidth={1.5} />}>Modules</SidebarItem>
        </SettingsNavGroup>
      </SettingsNav>
    </div>
  ),
};
