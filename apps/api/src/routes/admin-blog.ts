import { Hono } from "hono";
import { parseBody } from "../lib/validate.js";
import { requireArea, type AppEnv } from "../middleware/auth.js";
import { adminPost, adminPosts, createPost, deletePost, PostChanges, PostInput, PostVersion, setPostStatus, updatePost } from "../posts.js";

/** Blog authoring, mounted at `/v1/admin/blog`. */
export const adminBlogRoutes = new Hono<AppEnv>()
  .use(requireArea("blog"))
  .get("/", async (c) => c.json({ posts: await adminPosts() }))
  .post("/", async (c) => c.json(await createPost(await parseBody(c, PostInput)), 201))
  .get("/:id", async (c) => c.json(await adminPost(c.req.param("id"))))
  .patch("/:id", async (c) => c.json(await updatePost(c.req.param("id"), await parseBody(c, PostChanges))))
  .delete("/:id", async (c) => {
    await deletePost(c.req.param("id"));
    return c.body(null, 204);
  })
  .post("/:id/publish", async (c) => c.json(await setPostStatus(c.req.param("id"), "published", (await parseBody(c, PostVersion)).updatedAt)))
  .post("/:id/unpublish", async (c) => c.json(await setPostStatus(c.req.param("id"), "draft", (await parseBody(c, PostVersion)).updatedAt)));
