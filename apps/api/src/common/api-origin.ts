/** Public address of the API, without a trailing slash. */
export function getApiOrigin(): string {
  const origin =
    process.env.API_ORIGIN ?? `http://localhost:${process.env.PORT ?? 4000}`;
  return origin.replace(/\/+$/, "");
}
