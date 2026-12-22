import { vi } from "vitest";
import { createApp } from "../../../tools/repflow-mock/src/app.js";

/** Routes every fetch to a fresh in-process RepFlow mock. */
export function useRepflowMock() {
  const mock = createApp();
  vi.stubGlobal("fetch", (input: Request | string | URL, init?: RequestInit) => mock.request(input instanceof Request ? input : String(input), init));
  return mock;
}
