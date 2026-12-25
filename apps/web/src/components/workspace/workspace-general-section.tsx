"use client";

import { useWatch, type UseFormReturn } from "react-hook-form";
import {
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SettingsPreview,
} from "@repo/ui/client";
import type { WorkspaceGeneralFormValues } from "@repo/shared";
import { ADDRESS_ROWS, addressFieldsFrom } from "@/lib/address-form";
import { formatAppearsAs } from "./workspace-general-form";

export function WorkspaceGeneralSection({
  form,
  disabled,
}: {
  form: UseFormReturn<WorkspaceGeneralFormValues>;
  disabled: boolean;
}) {
  // React Hook Form needs register() to run again after a reset, and compiled code would skip it.
  "use no memo";

  const {
    register,
    control,
    formState: { errors },
  } = form;
  const values = useWatch({ control });
  const appearsAs = formatAppearsAs(
    values.name ?? "",
    addressFieldsFrom(values),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Postal address</CardTitle>
        <CardDescription>
          Required by CAN-SPAM and shown in the footer of every email sent from
          this workspace.
        </CardDescription>
      </CardHeader>
      <CardBody>
        {ADDRESS_ROWS.map((row) => (
          <div
            key={row.map((field) => field.key).join("-")}
            className={
              row.length > 1
                ? "grid grid-cols-1 gap-4 sm:grid-cols-2"
                : undefined
            }
          >
            {row.map((field) => (
              <Input
                key={field.key}
                label={field.label}
                placeholder={field.placeholder}
                error={errors[field.key]?.message}
                {...register(field.key)}
                disabled={disabled}
              />
            ))}
          </div>
        ))}
        <SettingsPreview>
          <span>{appearsAs ? `Appears as: ${appearsAs}` : "Appears as:"}</span>
        </SettingsPreview>
      </CardBody>
    </Card>
  );
}
