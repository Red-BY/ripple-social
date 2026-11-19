import { describe, expect, it } from "vitest";
import { readStorageBudget } from "./storage-budget.js";

const MB = 1024 * 1024;

describe("readStorageBudget", () => {
  it("defaults to 5 GB when IMAGE_STORAGE_BUDGET_MB is unset or empty", () => {
    expect(readStorageBudget(undefined)).toBe(5120 * MB);
    expect(readStorageBudget("")).toBe(5120 * MB);
  });

  it("reads a whole number of megabytes", () => {
    expect(readStorageBudget("250")).toBe(250 * MB);
  });

  it.each(["0", "-5", "1.5", "5GB", "lots"])("refuses %j, naming the variable", (value) => {
    expect(() => readStorageBudget(value)).toThrow(/IMAGE_STORAGE_BUDGET_MB/);
  });
});
