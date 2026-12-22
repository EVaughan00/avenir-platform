import { llmsTxt } from "@/lib/seo";

export const dynamic = "force-static";

/** /llms.txt: a plain-text summary of Avenir for AI assistants and crawlers. */
export function GET() {
  return new Response(llmsTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
