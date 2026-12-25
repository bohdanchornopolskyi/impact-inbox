import type { SendProviderData } from "@repo/shared";
import type { SelectOption } from "@repo/ui/client";

export function toOptions(
  items: { id: string; name: string }[] = [],
): SelectOption[] {
  return items.map((item) => ({ value: item.id, label: item.name }));
}

/** Keeps the selected value visible when it isn't among the loaded options. */
export function withSelected(
  options: SelectOption[],
  value: string,
  label: string,
): SelectOption[] {
  return !value || options.some((option) => option.value === value)
    ? options
    : [{ value, label }, ...options];
}

export function sendProviderOptions(
  providers: SendProviderData[] = [],
): SelectOption[] {
  const defaultProvider = providers.find((provider) => provider.isDefault);

  return [
    {
      value: "",
      label: defaultProvider
        ? `Workspace default (${defaultProvider.name})`
        : "Workspace default",
    },
    ...toOptions(providers),
  ];
}
