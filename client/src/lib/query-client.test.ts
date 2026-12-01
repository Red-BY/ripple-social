import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "./query-client";

describe("createQueryClient", () => {
  it("doesn't retry a failed load: Try again is the User's choice", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = createQueryClient();
    let calls = 0;
    const failing = () => {
      calls++;
      return Promise.reject(new Error("offline"));
    };
    await expect(client.fetchQuery({ queryKey: ["x"], queryFn: failing })).rejects.toThrow("offline");
    expect(calls).toBe(1);
  });

  it("remembers loaded content for as long as the app is open, and refreshes it on every return", () => {
    const options = createQueryClient().getDefaultOptions().queries;
    expect(options?.gcTime).toBe(Infinity);
    expect(options?.staleTime).toBe(0);
  });

  it("doesn't refresh on window focus or network reconnect", () => {
    const options = createQueryClient().getDefaultOptions().queries;
    expect(options?.refetchOnWindowFocus).toBe(false);
    expect(options?.refetchOnReconnect).toBe(false);
  });
});
