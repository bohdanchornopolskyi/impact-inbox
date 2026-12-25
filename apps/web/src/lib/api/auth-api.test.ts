import { afterEach, expect, it, vi } from "vitest";
import { confirmEmail } from "./auth-api";

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["session", "Bearer session"],
  [null, null],
])("confirms the email with session %s", async (token, authorization) => {
  const fetchMock = vi.fn(async (..._args: Parameters<typeof fetch>) =>
    Response.json({ data: { success: true } }),
  );
  vi.stubGlobal("fetch", fetchMock);

  await confirmEmail({ token: "email-token" }, token);

  const headers = new Headers(fetchMock.mock.calls[0]![1]?.headers);
  expect(headers.get("authorization")).toBe(authorization);
});
