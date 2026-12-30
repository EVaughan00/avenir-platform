import { Hono } from "hono";
import { z } from "zod";
import { parseBody } from "../lib/validate.js";
import { actorOf, requireArea, type AppEnv } from "../middleware/auth.js";
import { repflow } from "../repflow/index.js";
import { PackageChanges, PackageInput } from "../repflow/packages.js";

const PackageUpdate = PackageChanges.extend({ updatedAt: z.string().min(1) });

/** The studio's packages, mounted at `/v1/admin/packages`. RepFlow holds them and sells them through its payment processor. */
export const adminPackageRoutes = new Hono<AppEnv>()
  .use(requireArea("packages"))
  .get("/", async (c) => c.json(await repflow().adminPackages()))
  .post("/", async (c) => {
    const input = await parseBody(c, PackageInput);
    return c.json(await repflow().createPackage(input, c.req.header("Idempotency-Key"), await actorOf(c)), 201);
  })
  .patch("/:id", async (c) => {
    const { updatedAt, ...changes } = await parseBody(c, PackageUpdate);
    return c.json(await repflow().updatePackage(c.req.param("id"), changes, updatedAt, await actorOf(c)));
  });
