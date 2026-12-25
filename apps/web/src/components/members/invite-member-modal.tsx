"use client";

import { useEffect, useState } from "react";
import { Input, Select } from "@repo/ui/client";
import type { RoleOption } from "@/components/members/member-role-select";
import { FormModal } from "@/components/ui/form-modal";

type InviteMemberModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  roleOptions: RoleOption[];
  defaultRole: string;
  inviteHint?: string;
  isPending: boolean;
  onInvite: (input: { email: string; role: string }) => void;
};

export function InviteMemberModal({
  open,
  onOpenChange,
  title,
  description,
  roleOptions,
  defaultRole,
  inviteHint,
  isPending,
  onInvite,
}: InviteMemberModalProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(defaultRole);

  useEffect(() => {
    if (!open) {
      setEmail("");
      setRole(defaultRole);
    }
  }, [defaultRole, open]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      return;
    }

    onInvite({ email: trimmedEmail, role });
  }

  return (
    <FormModal
      open={open}
      onClose={() => onOpenChange(false)}
      title={title}
      description={description}
      formId="invite-member-form"
      submitLabel="Send invite"
      submitDisabled={!email.trim() || isPending}
    >
      <form id="invite-member-form" onSubmit={handleSubmit} className="mt-4 space-y-4">
        <Input
          label="Email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="colleague@company.com"
          autoFocus
        />
        <Select
          label="Role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
          options={roleOptions}
        />
        {inviteHint ? (
          <p className="text-2xs text-text-3">{inviteHint}</p>
        ) : null}
      </form>
    </FormModal>
  );
}
