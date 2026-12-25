import type { PhysicalAddressFields } from "@repo/shared";

export const ADDRESS_KEYS = [
  "streetLine1",
  "streetLine2",
  "city",
  "state",
  "postalCode",
  "country",
] as const satisfies readonly (keyof PhysicalAddressFields)[];

type AddressField = {
  key: keyof PhysicalAddressFields;
  label: string;
  placeholder: string;
};

export const ADDRESS_ROWS: AddressField[][] = [
  [
    {
      key: "streetLine1",
      label: "Street address",
      placeholder: "123 Main St",
    },
  ],
  [
    {
      key: "streetLine2",
      label: "Apt, suite, etc. (optional)",
      placeholder: "Suite 100",
    },
  ],
  [
    {
      key: "city",
      label: "City",
      placeholder: "San Francisco",
    },
    {
      key: "state",
      label: "State / province (optional)",
      placeholder: "CA",
    },
  ],
  [
    {
      key: "postalCode",
      label: "ZIP / postal code",
      placeholder: "94102",
    },
    {
      key: "country",
      label: "Country",
      placeholder: "United States",
    },
  ],
];

export function addressFieldsFrom(
  values: Partial<PhysicalAddressFields>,
): PhysicalAddressFields {
  return {
    streetLine1: values.streetLine1 ?? "",
    streetLine2: values.streetLine2 ?? "",
    city: values.city ?? "",
    state: values.state ?? "",
    postalCode: values.postalCode ?? "",
    country: values.country ?? "",
  };
}
