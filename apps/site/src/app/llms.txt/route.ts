import { listPosts } from "@/lib/blog";
import { llmsTxt } from "@/lib/seo";

export const dynamic = "force-static";

/** /llms.txt: a plain-text summary of Avenir and its blog for AI assistants and crawlers. */
export async function GET() {
  return new Response(llmsTxt(await listPosts()), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
