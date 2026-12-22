import { content } from "@/content";
import { brand } from "@/lib/brand";
import { siteUrl } from "@/lib/env";

const { meta, problem, whatYouGet, ai, contact, faq } = content;

/** What a client gets, as plain names: the three product cards plus the CRM. */
export const deliverables = [...whatYouGet.items.map((i) => ({ name: i.title, description: i.body })), { name: whatYouGet.crm.label, description: whatYouGet.crm.body }];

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
        itemListElement: deliverables.map((d) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: d.name, description: d.description } })),
      },
    },
    {
      "@type": "FAQPage",
      "@id": `${siteUrl}/#faq`,
      mainEntity: faq.items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ],
};

/** The llms.txt summary (llmstxt.org format), built from the same copy as the page. */
export function llmsTxt(): string {
  return [
    `# ${meta.product}`,
    "",
    `> ${meta.description}`,
    "",
    "## The problem",
    "",
    problem.body,
    "",
    ...problem.result.map((r) => `- ${r.title}: ${r.detail}`),
    "",
    ...problem.costs.map((c) => `- ${c.title}: ${c.body}`),
    "",
    `${problem.options.label}:`,
    ...problem.options.items.map((o) => `- ${o.name}: ${o.body}`),
    "",
    problem.promise.join(" "),
    "",
    "## What you get",
    "",
    ...deliverables.map((d) => `- ${d.name}: ${d.description}`),
    ...whatYouGet.crm.features.map((f) => `  - ${f}`),
    "",
    `## ${ai.eyebrow}`,
    "",
    ai.body,
    "",
    ...ai.items.map((i) => `- ${i.title}: ${i.body}`),
    "",
    "## Questions",
    "",
    ...faq.items.map((f) => `- ${f.q} ${f.a}`),
    "",
    "## Contact",
    "",
    `- Email: ${contact.email}`,
    `- [Home page](${siteUrl}/): overview and enquiry form`,
    `- [Start a project](${siteUrl}/#contact)`,
    `- [Privacy policy](${siteUrl}/privacy)`,
    "",
  ].join("\n");
}
