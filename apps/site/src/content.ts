/**
 * All copy on the site. The brand name, tagline and colors come from brand.config.json.
 * Client logos live in public/clients.
 */
export const content = {
  meta: {
    /** The product name used in structured data and llms.txt. */
    product: "Avenir Platform",
    serviceType: "Custom software development",
    areaServed: "United States",
    description:
      "Avenir replaces the stack of tools small businesses juggle with one custom system for your experience and your communication: your website, web app, iOS and Android apps and an AI-powered CRM, built around how your business actually runs.",
  },

  nav: [
    { href: "/#problem", label: "Why Avenir" },
    { href: "/#what-you-get", label: "What you get" },
    { href: "/#ai", label: "AI" },
    { href: "/#proof", label: "See it live" },
    { href: "/#faq", label: "FAQ" },
  ],

  cta: "Start a project",
  signIn: "Sign in",
  contactLink: "Contact",

  hero: {
    eyebrow: "Custom software for service businesses",
    struck: "White label",
    title: ["Wears your name.", "Works your way."],
    body: "Swap the stack of tools you juggle for one system built around how you run: your website, web app, iOS and Android apps and CRM. Your brand on every screen, your workflow in every feature.",
    secondaryCta: "What you get",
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
    // displayHeight (px) balances the logos optically: a wide wordmark needs less height than a stacked crest.
    items: [
      { name: "Unbound Training", src: "/clients/unbound-training.png", width: 360, height: 242, displayHeight: 78 },
      { name: "F45 Training Arvada Ridge", src: "/clients/f45-training.svg", width: 163, height: 50, displayHeight: 44 },
      { name: "Nurture Skin & Body", src: "/clients/nurture-skin-body.png", width: 360, height: 265, displayHeight: 82 },
      { name: "Silas", src: "/clients/silas.svg", width: 400, height: 300, displayHeight: 84 },
    ],
  },

  problem: {
    eyebrow: "The problem",
    title: "Too many tools for two jobs.",
    body: "It's common for a small business to juggle six to ten platforms: a website builder, booking, payments, texting, email marketing, a CRM, reviews, forms. Strip it back and they do two jobs: your experience and your communication.",
    tools: ["Website builder", "Booking", "Payments", "Texting", "Email marketing", "CRM", "Reviews", "Forms", "Spreadsheets"],
    toolsLabel: "The usual stack",
    result: [
      { title: "Your experience", detail: "How clients find you, book and buy: site, apps, booking, payments" },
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
        { name: "Avenir", body: "Built for you, with most projects live in about two weeks, at a price small businesses can afford." },
      ],
    },
    promise: ["Our software adapts to your business.", "Your business doesn't have to adapt to software anymore."],
  },

  whatYouGet: {
    eyebrow: "What you get",
    title: "Two jobs, done properly.",
    body: "Your experience and your communication, built for you and wired together, so a lead from your site, a booking in your app and a payment at the front desk land in one place.",
    experienceLabel: "Your experience",
    items: [
      { title: "Marketing website", body: "Fast, search- and AI-friendly, and written for your customers. Its forms feed your CRM directly." },
      { title: "Web app for your team", body: "Your schedule of appointments and classes, client records and admin tools, behind your own sign-in." },
      { title: "iOS and Android apps", body: "Native apps in the App Store and Google Play under your name, so clients book, buy packages and manage memberships from their phone." },
      { title: "Bookings and payments", body: "1:1 appointments and group classes in one booking system, packages and memberships, payments through your own Stripe, and referral discounts." },
    ],
    crm: {
      groupLabel: "Your communication",
      label: "RepFlow",
      title: "A CRM that keeps in touch",
      body: "RepFlow sits behind everything and handles the conversation with every client, from first enquiry to tenth renewal.",
      features: ["One record per client", "Two-way texting", "Calls", "Follow-up automations", "AI replies", "Suggested next steps"],
    },
  },

  ai: {
    eyebrow: "AI built in",
    title: "The follow-up, handled.",
    body: "RepFlow's AI does the work a stack of tools leaves to you. It works from your business's own information and hands off to your team when a person should step in.",
    items: [
      { icon: "call", title: "AI voice calling", body: "Calls new leads moments after they enquire, handles calls, leaves voicemail and hands off to your team." },
      { icon: "chat", title: "Replies and support", body: "Answers client texts during the hours you set, using your own hours, offers and policies. When it shouldn't answer, it passes the conversation to staff." },
      { icon: "flow", title: "Smart automations", body: "Follow-ups triggered by real events: a new lead, a booking made or cancelled, a package bought or running out, a referral signing up. Intro offers go out as personal messages." },
      { icon: "next", title: "Suggested next steps", body: "Shows who to follow up with and what to offer them next." },
    ],
  },

  proof: {
    eyebrow: "See it live",
    title: "You're looking at it.",
    body: "This page, the sign-in behind it and the CRM your enquiry lands in are the same platform we'd build for you. Fill in the form below and you become a lead in our RepFlow, the way your customers will in yours.",
    steps: [
      { label: "This website", detail: "Your brand, your words, live in days" },
      { label: "The form below", detail: "Every enquiry is captured, none lost in an inbox" },
      { label: "Our CRM", detail: "RepFlow files the lead and starts follow-up right away" },
      { label: "Our team app", detail: "Where we see your enquiry and reply" },
    ],
    leadCard: { title: "New lead", source: "Avenir website", status: "Follow-up started", time: "Just now" },
    signInNote: "Clients and our team use the same sign-in.",
    signInCta: "Sign in to the web app",
  },

  howItWorks: {
    eyebrow: "How it works",
    title: "From first call to launch day.",
    steps: [
      { title: "Talk", body: "A short call about your business, your customers and what is slowing you down." },
      { title: "Map", body: "We write down how you actually work and turn it into a dated plan and a fixed quote." },
      { title: "Build", body: "You see working software early and often, on your own domain, not slideware." },
      { title: "Launch and grow", body: "We ship to the web and the app stores, move your clients over, and keep improving it." },
    ],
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
        a: "Most projects go live in about two weeks. After the first call you get a dated plan, and bigger builds ship in stages so you're using it early rather than waiting for the end.",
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
