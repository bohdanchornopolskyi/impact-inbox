export const SOME_FIELD_REQUIRED = {
  message: "At least one field is required",
};

export function hasSomeField(value: object): boolean {
  return Object.values(value).some((field) => field !== undefined);
}
