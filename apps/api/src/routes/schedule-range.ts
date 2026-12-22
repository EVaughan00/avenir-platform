import type { Context } from "hono";
import { addDays, daysBetween, isDate, todayIn } from "../lib/dates.js";
import { badRequest } from "../lib/errors.js";
import { repflow } from "../repflow/index.js";

const MAX_DAYS = 31;

/** `from` and `to` (YYYY-MM-DD) from the query. Defaults to today and a week ahead in the studio's timezone. */
export async function scheduleRange(c: Context): Promise<{ from: string; to: string }> {
  let from = c.req.query("from");
  let to = c.req.query("to");
  if (from !== undefined && !isDate(from)) throw badRequest("from must be YYYY-MM-DD");
  if (to !== undefined && !isDate(to)) throw badRequest("to must be YYYY-MM-DD");
  from ??= todayIn((await repflow().studio()).timezone);
  to ??= addDays(from, 7);
  const days = daysBetween(from, to);
  if (days < 0) throw badRequest("to must not be before from");
  if (days > MAX_DAYS) throw badRequest(`from and to can be at most ${MAX_DAYS} days apart`);
  return { from, to };
}
