import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

export type AuthNoticeProps = {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
};

export function AuthNotice({ icon, title, children, className }: AuthNoticeProps) {
  return (
    <div className={cn("text-center", className)}>
      <div className="mx-auto mb-4 inline-flex size-[52px] items-center justify-center rounded-full bg-accent-soft">
        {icon}
      </div>
      <h1 className="text-xl leading-normal font-semibold tracking-snug text-text">
        {title}
      </h1>
      <div className="mt-2 text-md leading-normal text-text-3">
        {children}
      </div>
    </div>
  );
}

export function AuthNoticeEmail({ email }: { email: string }) {
  return (
    <span className="font-mono text-sm text-text-2">{email}</span>
  );
}
