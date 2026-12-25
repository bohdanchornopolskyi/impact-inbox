/** Public address of the API, without a trailing slash. */
export function getApiOrigin(): string {
  const origin =
    process.env.API_ORIGIN ?? `http://localhost:${process.env.PORT ?? 4000}`;
  return origin.replace(/\/+$/, "");
}

/** Address of the web app, exactly as configured: CORS compares it with the browser's origin. */
export function getWebOrigin(): string {
  return process.env.WEB_ORIGIN ?? "http://localhost:3000";
}
