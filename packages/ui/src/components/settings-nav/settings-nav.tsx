import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export type SettingsNavProps = HTMLAttributes<HTMLElement>;

export function SettingsNav({ className, ...props }: SettingsNavProps) {
  return (
    <nav
      className={cn(
        "flex w-66 shrink-0 flex-col gap-5 overflow-y-auto border-r border-border bg-surface px-4 py-6 max-md:w-full max-md:flex-row max-md:flex-wrap max-md:gap-1 max-md:border-r-0 max-md:border-b max-md:px-3 max-md:py-2",
        className,
      )}
      {...props}
    />
  );
}

export type SettingsNavHeaderProps = {
  title: string;
  subtitle?: string;
};

export function SettingsNavHeader({ title, subtitle }: SettingsNavHeaderProps) {
  return (
    <div className="flex flex-col gap-0.75 px-2 max-md:hidden">
      <p className="text-[19px] font-bold leading-none text-text">{title}</p>
      {subtitle ? (
        <p className="text-[12.5px] text-text-3">{subtitle}</p>
      ) : null}
    </div>
  );
}

export type SettingsNavGroupProps = {
  title: string;
  children: ReactNode;
};

export function SettingsNavGroup({ title, children }: SettingsNavGroupProps) {
  return (
    <div className="flex flex-col max-md:contents">
      <p className="px-2 text-[10.5px] font-semibold tracking-wide text-text-3 uppercase max-md:hidden">
        {title}
      </p>
      <div className="h-1.5 max-md:hidden" />
      <div className="flex flex-col gap-0.5 max-md:contents">{children}</div>
    </div>
  );
}
