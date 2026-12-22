import { env } from "../config/env.js";
import { RepFlow } from "./client.js";

export { RepFlow } from "./client.js";

let instance: RepFlow | undefined;

export function repflow(): RepFlow {
  instance ??= new RepFlow(env().REPFLOW_URL, env().REPFLOW_KEY);
  return instance;
}
