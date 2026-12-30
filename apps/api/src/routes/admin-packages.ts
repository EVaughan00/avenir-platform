import { Hono } from "hono";
import { z } from "zod";
import { parseBody } from "../lib/validate.js";
import { actorOf, requireArea, type AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";

const count = z.number().int().min(1);
const Interval = z.enum(["week", "month", "year"]);

const fields = {
  description: z.string().trim().max(4000).optional(),
  interval: Interval.optional(),
  /** Minor units. Null: not sold online. */
  price: z.object({ amount: count, currency: z.string().regex(/^[a-z]{3}$/) }).nullable().optional(),
  paymentPlan: z.object({ installments: z.number().int().min(2).max(24), amount: count }).nullable().optional(),
  sessions: count.nullable().optional(),
  durationDays: count.nullable().optional(),
  coversAll: z.boolean().optional(),
  serviceIds: z.array(z.string().min(1)).max(200).optional(),
  listed: z.boolean().optional(),
};
const name = z.string().trim().min(1).max(120);

const PackageCreate = z.object({ name, billing: z.enum(["one_time", "recurring"]), ...fields });
const PackageUpdate = z.object({ name: name.optional(), active: z.boolean().optional(), ...fields, updatedAt: z.string().min(1) });

/** The studio's packages, mounted at `/v1/admin/packages`. RepFlow holds them and sells them through its payment processor. */
export const adminPackageRoutes = new Hono<AppEnv>()
  .use(requireArea("packages"))
  .get("/", async (c) => c.json(await repflow().adminPackages()))
  .post("/", async (c) => {
    const input = await parseBody(c, PackageCreate);
    return c.json(await repflow().createPackage(input, c.req.header("Idempotency-Key"), await actorOf(c, "manage_packages")), 201);
  })
  .patch("/:id", async (c) => {
    const { updatedAt, ...changes } = await parseBody(c, PackageUpdate);
    return c.json(await repflow().updatePackage(c.req.param("id"), changes, updatedAt, await actorOf(c, "manage_packages")));
  });
