/**
 * All copy on the site. The brand name, tagline and colors come from brand.config.json.
 * Client logos live in public/clients.
 */

/** A team member. `photo` is a path under public/ (e.g. "/team/evan-vaughan.jpg"); without one the page shows initials. */
export type Person = { name: string; role: string; years: number; linkedin: string; photo?: string };

/** A client logo under public/. `displayHeight` (px) balances the logos optically: a wide wordmark needs less height than a stacked crest. */
export type Client = {
  name: string;
  src: string;
  width: number;
  height: number;
  displayHeight: number;
  /** The slug of the client's case study. The logo links to it once that post is published. */
  caseStudy?: string;
};

const clients: Client[] = [
  { name: "Unbound Training", src: "/clients/unbound-training.png", width: 360, height: 242, displayHeight: 78, caseStudy: "case-study-unbound-training" },
  { name: "F45 Training Arvada Ridge", src: "/clients/f45-training.svg", width: 163, height: 50, displayHeight: 44, caseStudy: "case-study-f45-training-arvada-ridge" },
  { name: "Nurture Skin & Body", src: "/clients/nurture-skin-body.png", width: 360, height: 265, displayHeight: 82, caseStudy: "case-study-nurture-skin-and-body" },
  { name: "Silas", src: "/clients/silas.svg", width: 400, height: 300, displayHeight: 84, caseStudy: "case-study-silas" },
];

const people: Person[] = [
  { name: "Evan Vaughan", role: "Senior AI and platform engineer", years: 8, linkedin: "https://www.linkedin.com/in/evm-vaughan/", photo: "/team/evan-vaughan.jpg" },
  { name: "Michael Samon", role: "Senior AI and platform engineer", years: 8, linkedin: "https://www.linkedin.com/in/msamon/", photo: "/team/michael-samon.jpg" },
];

export const content = {
  meta: {
    /** The product name used in structured data and llms.txt. */
    product: "Avenir Platform",
    serviceType: "Custom software development",
    areaServed: "United States",
    description:
      "Avenir builds small service businesses their own custom software in two weeks: your website, web app and native iOS and Android apps under your name, plus an AI-powered CRM, built around what you want to ship and how your business runs.",
  },

  nav: [
    { href: "/#problem", label: "Why Avenir" },
    { href: "/#how-it-works", label: "How it works" },
    { href: "/#team", label: "Team" },
    { href: "/#what-you-get", label: "What you get" },
    { href: "/#faq", label: "FAQ" },
    { href: "/blog", label: "Blog" },
  ],

  cta: "Start a project",
  signIn: "Sign in",
  contactLink: "Contact",

  hero: {
    eyebrow: "Custom software for service businesses",
    struck: "White label",
    title: ["Wears your name.", "Works your way."],
    body: "Swap the stack of tools you juggle for one system built around how you run: your website, web app, iOS and Android apps and CRM. Your brand on every screen, built in two weeks.",
    secondaryCta: "See the two weeks",
    deliverablesLabel: "Included",
    deliverables: ["Website", "Web app", "iOS", "Android", "CRM"],
  },

  /** The hero's product mockup. Placeholder business details, shown as an example build. */
  mockup: {
    domain: "yourbusiness.com",
    business: "Your Business",
    nav: ["Services", "Classes", "Pricing"],
    headline: "Book online in seconds",
    cta: "Book now",
    /** `kind` tags each slot as a 1:1 appointment or a group class. */
    sessions: [
      { time: "9:00", name: "Consultation", kind: "1:1", detail: "with Maya", full: false },
      { time: "12:15", name: "Group class", kind: "Class", detail: "Full", full: true },
      { time: "3:30", name: "Follow-up", kind: "1:1", detail: "with Jordan", full: false },
    ],
    phoneTitle: "Today",
    phoneCta: "Book",
    lead: { label: "New lead", detail: "From your website" },
  },

  clients: {
    title: "Running on Avenir",
    caseStudyLabel: "Case study",
    items: clients,
  },

  problem: {
    eyebrow: "The problem",
    title: "Too many tools for two jobs.",
    body: "It's common for a small business to juggle six to ten platforms: a website builder, booking, payments, texting, email marketing, a CRM, reviews, forms. Strip it back and they do two jobs: your experience and your communication.",
    tools: ["Website builder", "Booking", "Payments", "Texting", "Email marketing", "CRM", "Reviews", "Forms", "Spreadsheets"],
    toolsLabel: "The usual stack",
    result: [
      { title: "Your experience", detail: "How clients find you and use what you offer: site, apps, payments" },
      { title: "Your communication", detail: "How you stay in touch: CRM, texting, calls, follow-up, AI replies" },
    ],
    resultLabel: "With Avenir",
    costs: [
      { title: "Cheap per tool", body: "Each white-label subscription looks small on its own." },
      { title: "Expensive in total", body: "Stack them to centralize and the monthly bill keeps climbing." },
      { title: "Costly in between", body: "Tools that don't talk to each other leave you copying data and chasing follow-ups by hand. And none of them fit how you work." },
    ],
    options: {
      label: "Your options",
      items: [
        { name: "White-label tools", body: "Cheap to start, expensive to stack, and never quite yours." },
        { name: "Hiring a software team", body: "Built for you, but it takes months and a budget sized for much bigger companies." },
        { name: "Avenir", body: "Built for you in two weeks, at a price small businesses can afford." },
      ],
    },
    promise: ["Our software adapts to your business.", "Your business doesn't have to adapt to software anymore."],
  },

  howItWorks: {
    eyebrow: "How it works",
    title: "Two weeks, start to submitted.",
    body: "One week building together, one week using it for real. You see working software the day after we first meet.",
    milestones: [
      { figure: "24 hrs", label: "MVP live and in your hands" },
      { figure: "1 hr", label: "Working session each day of week 1" },
      { figure: "Day 14", label: "Submitted for App Store and Google Play review" },
    ],
    weeks: [
      {
        label: "Week 1",
        title: "Product intensive",
        steps: [
          { when: "Day 1", body: "Our first meeting defines the MVP. It's live within 24 hours, and you get the apps to view and test right away." },
          { when: "Every day", body: "One hour together. Between sessions, our team builds what we discussed." },
          { when: "Throughout", body: "You're in the driver's seat on design decisions. We fill in the technical gaps." },
        ],
      },
      {
        label: "Week 2",
        title: "Iterate",
        steps: [
          { when: "Day to day", body: "You run the product in your business and send feedback whenever something comes up, an idea or an issue. We turn it around." },
          { when: "Day 14", body: "The full product is complete and submitted to App Store and Google Play review." },
        ],
      },
    ],
  },

  team: {
    eyebrow: "Who you're working with",
    title: "The engineers who build it.",
    body: "No hand-offs to juniors or account managers. The people in your daily session are the people writing the code, which is why two weeks is enough.",
    credential: "Both have spent almost a decade architecting products for enterprise clients.",
    yearsLabel: "years of experience",
    people,
  },

  whatYouGet: {
    eyebrow: "What you get",
    title: "One system, built for you.",
    body: "Your experience and your communication, wired together, so a lead from your site, a sign-up in your app and a payment land in one place.",
    items: [
      { icon: "site", title: "Marketing website", body: "Fast, search- and AI-friendly, with forms that feed your CRM." },
      { icon: "app", title: "Web app", body: "For your clients, your team, or both: client portals, admin tools and the way you run things, behind your own sign-in." },
      { icon: "phone", title: "iOS and Android apps", body: "Your product in your clients' hands: native apps under your name in the App Store and Google Play, built around what you want to ship, from booking and memberships to a simple accountability app." },
      { icon: "bookings", title: "Bookings and payments", body: "Built in when you need them: appointments, classes, packages, memberships and referral discounts, paid through your own Stripe." },
      { icon: "crm", title: "RepFlow CRM", body: "One record per client, two-way texting, calls and follow-up, from first enquiry to tenth renewal." },
      { icon: "ai", title: "AI built in", body: "AI voice calling, auto-replies and support, and smart automations, with a hand-off to your team when a person should step in." },
    ],
    proof: "This site and the CRM behind it run on the same platform. Send the form below and you land in our RepFlow as a lead.",
  },

  faq: {
    eyebrow: "FAQ",
    title: "Straight answers.",
    items: [
      {
        q: "Is this white label?",
        a: "No. A white-label app is someone else's product with your logo swapped in. We design and build each project around your services, your schedule and your customers, and it ships under your name everywhere.",
      },
      {
        q: "Who owns it?",
        a: "You do. Your domain, your brand, your client data and your app store listings stay in your name. Payments go through your own Stripe account, so your revenue never passes through us.",
      },
      {
        q: "How long does it take?",
        a: "Two weeks. In week 1 we define the MVP in our first meeting, have it live within 24 hours, then meet for an hour each day while we build. In week 2 you use it in your business and we turn your feedback around. By day 14 the full product is complete and submitted to App Store and Google Play review.",
      },
      {
        q: "How do you price a project?",
        a: "We quote each project up front once we understand the scope, at a price a small business can afford, so you know the cost before we start. No per-seat fees as your team grows.",
      },
      {
        q: "I already have a website or a CRM. Do I start over?",
        a: "No. We can move your clients and their history into RepFlow, or build on top of the CRM and tools you already use. It's custom software, so if your system is online, we can connect to it.",
      },
    ],
  },

  contact: {
    eyebrow: "Start a project",
    title: "Tell us what you're building.",
    body: "A few lines is enough. We reply within one working day, and this message goes straight into the CRM we'd build you.",
    email: "evaughan@avenirsolutions.tech",
    emailLabel: "Prefer email?",
    form: {
      nameLabel: "Name",
      emailLabel: "Work email",
      phoneLabel: "Phone",
      optional: "optional",
      businessLabel: "Business name",
      needLabel: "What do you need?",
      needs: ["The full set: site, apps and CRM", "Marketing website", "Web app", "iOS and Android apps", "CRM and bookings", "Not sure yet"],
      messageLabel: "Tell us about your business",
      messagePlaceholder: "What you do, how many clients you serve, and what's not working today.",
      submit: "Send enquiry",
      sending: "Sending…",
      successTitle: "Enquiry received",
      success: "It's now a lead in our RepFlow. We'll reply within one working day.",
      error: "Your message didn't send. Please try again, or email us directly.",
      needName: "Please add your name.",
      needEmail: "Please add an email address so we can reply.",
      badEmail: "Please check your email address.",
      badPhone: "Please check your phone number, or leave it blank.",
    },
  },

  blog: {
    title: "Blog",
    body: "Case studies from our clients, honest comparisons with the tools you may be using, and notes on running a service business on software built for it.",
    empty: "No posts yet. Check back soon.",
    tagsLabel: "Tags",
    /** Post dates show in this time zone. */
    timeZone: "America/Denver",
  },

  footer: {
    note: "Websites, apps and CRMs, built for one business at a time.",
  },

  privacy: {
    title: "Privacy policy",
    updated: "Last updated December 22, 2026",
    contactHeading: "Contact",
    contactLead: "Questions about this policy go to",
    intro: "This policy explains how Avenir collects and uses personal information through this website and the software we build and run for our clients.",
    sections: [
      {
        heading: "What we collect",
        body: "When you send an enquiry we collect your name, email address, phone number, business name and anything you choose to tell us. When you sign in to our web app we keep the account details needed to let you in.",
      },
      {
        heading: "How we use it",
        body: "We use your details to reply to you, scope and deliver projects, and support the software we run for you. Enquiries are stored in our CRM so we can follow up. We do not add you to marketing lists without asking.",
      },
      {
        heading: "Our clients' customers",
        body: "When we build and run software for a business, that business decides what information it collects from its own customers and how it is used. We process that information only on its behalf and only to run the service.",
      },
      {
        heading: "Payments",
        body: "Payments in the software we build go through each business's own payment provider, such as Stripe, on the provider's secure checkout. We never see or store card details.",
      },
      {
        heading: "Sharing",
        body: "We do not sell personal information. We share it only with the services that host and run our software, such as our hosting, authentication, CRM and messaging providers, and only as needed.",
      },
      {
        heading: "Your choices",
        body: "You can ask us to see, correct or delete the information we hold about you at any time by emailing us.",
      },
    ],
  },
};
