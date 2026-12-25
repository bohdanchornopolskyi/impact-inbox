import type { ReactNode } from "react";
import { Logo } from "../logo/logo";

export type AuthShellProps = {
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  logoHref?: string;
};

export function AuthShell({
  title,
  description,
  children,
  footer,
  logoHref,
}: AuthShellProps) {
  const hasHeading = Boolean(title);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-page px-5 py-10">
      <div className="w-full max-w-auth-shell">
        <Logo centered href={logoHref} />
        <div className="rounded-2xl border border-border bg-surface-card px-auth-card-x pt-auth-card-pt pb-auth-card-pb shadow-sm">
          {hasHeading ? (
            <div className="mb-auth-heading">
              <h1 className="text-xl leading-normal font-semibold tracking-snug text-text">
                {title}
              </h1>
              {description ? (
                <p className="mt-1.5 text-md leading-normal text-text-3">
                  {description}
                </p>
              ) : null}
            </div>
          ) : null}
          {children}
        </div>
        {footer ? (
          <div className="mt-auth-footer text-center text-md text-text-3">
            {footer}
          </div>
        ) : null}
        <p className="mt-auth-copyright text-center text-2xs text-text-3">
          © 2026 Impact Inbox
        </p>
      </div>
    </div>
  );
}
