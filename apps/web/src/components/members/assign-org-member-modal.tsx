"use client";

import { useEffect, useState } from "react";
import { Select } from "@repo/ui/client";
import type { MemberListItem } from "@/components/members/member-list";
import type { RoleOption } from "@/components/members/member-role-select";
import { FormModal } from "@/components/ui/form-modal";

type AssignOrgMemberModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  candidates: MemberListItem[];
  roleOptions: RoleOption[];
  defaultRole: string;
  isPending: boolean;
  onAssign: (input: { email: string; role: string }) => void;
};

export function AssignOrgMemberModal({
  open,
  onOpenChange,
  candidates,
  roleOptions,
  defaultRole,
  isPending,
  onAssign,
}: AssignOrgMemberModalProps) {
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState(defaultRole);

  useEffect(() => {
    if (!open) {
      setUserId("");
      setRole(defaultRole);
    }
  }, [defaultRole, open]);

  const selectedMember = candidates.find((candidate) => candidate.userId === userId);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!selectedMember) {
      return;
    }

    onAssign({ email: selectedMember.email, role });
  }

  return (
    <FormModal
      open={open}
      onClose={() => onOpenChange(false)}
      title="Add org member"
      description="Assign an existing organization member to this workspace."
      formId="assign-org-member-form"
      submitLabel="Add to workspace"
      submitDisabled={!selectedMember || isPending}
    >
      <form
        id="assign-org-member-form"
        onSubmit={handleSubmit}
        className="mt-4 space-y-4"
      >
        {candidates.length === 0 ? (
          <p className="text-sm text-text-2">
            All organization members are already on this workspace.
          </p>
        ) : (
          <>
            <Select
              label="Member"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
              options={[
                { value: "", label: "Select a member" },
                ...candidates.map((candidate) => ({
                  value: candidate.userId,
                  label: `${candidate.name} (${candidate.email})`,
                })),
              ]}
            />
            <Select
              label="Workspace role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
              options={roleOptions}
            />
          </>
        )}
      </form>
    </FormModal>
  );
}
