import { content } from "@/content";
import type { Post, PostSummary } from "@/lib/blog";
import { brand } from "@/lib/brand";
import { shareImage, siteUrl } from "@/lib/env";

/** JSON for a script tag; "<" is escaped so the copy can never close it. */
export const jsonLdHtml = (data: object) => JSON.stringify(data).replace(/</g, "\\u003c");

const { meta, problem, howItWorks, team, whatYouGet, contact, faq } = content;

/** schema.org Organization plus the service it offers, for search engines and AI crawlers. */
export const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: brand.name,
      url: siteUrl,
      logo: `${siteUrl}/brand/avenir-mark.png`,
      email: contact.email,
      slogan: brand.tagline,
      description: meta.description,
      contactPoint: { "@type": "ContactPoint", contactType: "sales", email: contact.email, url: `${siteUrl}/#contact` },
      employee: team.people.map((p) => ({
        "@type": "Person",
        name: p.name,
        jobTitle: p.role,
        sameAs: [p.linkedin],
        ...(p.photo && { image: `${siteUrl}${p.photo}` }),
      })),
    },
    {
      "@type": "Service",
      "@id": `${siteUrl}/#service`,
      name: meta.product,
      serviceType: meta.serviceType,
      description: meta.description,
      provider: { "@id": `${siteUrl}/#organization` },
      areaServed: meta.areaServed,
      url: siteUrl,
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: whatYouGet.title,
        itemListElement: whatYouGet.items.map((i) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: i.title, description: i.body } })),
      },
    },
    {
      "@type": "FAQPage",
      "@id": `${siteUrl}/#faq`,
      mainEntity: faq.items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ],
};

/** schema.org BlogPosting for a post's page. A post signed with the brand's name is by the organization. */
export function postJsonLd(post: Post) {
  const url = `${siteUrl}/blog/${post.slug}`;
  const organization = { "@id": `${siteUrl}/#organization` };
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#post`,
    headline: post.title,
    description: post.metaDescription,
    image: post.coverImageUrl ?? shareImage,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    author: post.authorName === brand.name ? organization : { "@type": "Person", name: post.authorName },
    publisher: organization,
    keywords: post.tags,
    mainEntityOfPage: url,
    url,
  };
}

/** The llms.txt summary (llmstxt.org format), built from the same copy as the page and the blog's published posts. */
export function llmsTxt(posts: PostSummary[]): string {
  return [
    `# ${meta.product}`,
    "",
    `> ${meta.description}`,
    "",
    "## The problem",
    "",
    problem.body,
    "",
    problem.alternatives,
    "",
    ...problem.result.map((r) => `- ${r.title}: ${r.detail}`),
    "",
    `${problem.options.label}:`,
    ...problem.options.items.map((o) => `- ${o.name}: ${o.body}`),
    "",
    problem.promise.join(" "),
    "",
    `## ${howItWorks.eyebrow}`,
    "",
    howItWorks.title,
    "",
    ...howItWorks.steps.map((s) => `- ${s.label}: ${s.title}. ${s.body}`),
    "",
    `## ${team.eyebrow}`,
    "",
    team.body,
    "",
    ...team.people.map((p) => `- ${p.name}, ${p.role}, ${p.years} ${team.yearsLabel}`),
    "",
    team.credential,
    "",
    "## What you get",
    "",
    whatYouGet.body,
    "",
    ...whatYouGet.items.map((i) => `- ${i.title}: ${i.body}`),
    "",
    `- ${whatYouGet.connections.title}: ${whatYouGet.connections.body} For example: ${whatYouGet.connections.examples.join(", ")}.`,
    "",
    whatYouGet.proof,
    "",
    "## Questions",
    "",
    ...faq.items.map((f) => `- ${f.q} ${f.a}`),
    "",
    ...(posts.length ? ["## Blog", "", ...posts.map((p) => `- [${p.title}](${siteUrl}/blog/${p.slug})${p.excerpt && `: ${p.excerpt}`}`), ""] : []),
    "## Contact",
    "",
    `- Email: ${contact.email}`,
    `- [Home page](${siteUrl}/): overview and enquiry form`,
    `- [Start a project](${siteUrl}/#contact)`,
    `- [Privacy policy](${siteUrl}/privacy)`,
    "",
  ].join("\n");
}
