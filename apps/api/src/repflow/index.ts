import { env } from "../config/env.js";
import { RepFlow } from "./client.js";

export { RepFlow, type ClientIdentity, type LinkAnswer } from "./client.js";

let instance: RepFlow | undefined;

/** Drops the shared client with everything it remembers. For tests. */
export function resetRepflow() {
  instance = undefined;
}

export function repflow(): RepFlow {
  const { REPFLOW_URL, REPFLOW_LOCATION, REPFLOW_APP_KEY, REPFLOW_LEAD_KEY } = env();
  instance ??= new RepFlow({ url: REPFLOW_URL, location: REPFLOW_LOCATION, appKey: REPFLOW_APP_KEY, leadKey: REPFLOW_LEAD_KEY });
  return instance;
}
