import { vi } from "vitest";
import { createApp } from "../../../tools/repflow-mock/src/app.js";
import type { Seed } from "../../../tools/repflow-mock/src/seed.js";
import { resetRepflow } from "../src/repflow/index.js";

/** Routes every fetch to a fresh in-process RepFlow mock, and forgets what the API remembered of the last one. */
export function useRepflowMock(seed?: Seed) {
  const mock = createApp(seed);
  resetRepflow();
  vi.stubGlobal("fetch", (input: Request | string | URL, init?: RequestInit) => mock.request(input instanceof Request ? input : String(input), init));
  return mock;
}
