/**
 * All copy on the site. Replace it for a new studio; the brand name, tagline and colors come from brand.config.json.
 * Offerings and prices come from the API. The phone and email shown come from the API's business record when it has them,
 * with `contact` below as the fallback.
 */
export const content = {
  meta: {
    description: "Small-group classes and personal coaching for every level. Book your first class online in a minute.",
  },

  nav: [
    { href: "/#about", label: "About" },
    { href: "/#offerings", label: "Offerings" },
    { href: "/#how-it-works", label: "How it works" },
    { href: "/#faq", label: "FAQ" },
    { href: "/#contact", label: "Contact" },
  ],

  hero: {
    eyebrow: "Classes · Coaching · Community",
    title: "Get stronger, with people who know your name.",
    body: "Small-group classes and one-to-one coaching for every level. Expert coaches, a schedule that fits your week, and a community that keeps you coming back.",
    primaryCta: "Book a class",
    secondaryCta: "See offerings",
    highlights: [
      { value: "12", label: "people max per class" },
      { value: "40+", label: "classes every week" },
      { value: "1:1", label: "coaching available" },
    ],
  },

  about: {
    eyebrow: "About the studio",
    title: "Training that meets you where you are.",
    body: [
      "We started this studio for people who wanted more than a gym membership: coaching that pays attention, programming that makes sense, and a room full of people cheering each other on.",
      "Whether you are brand new to exercise or coming back after time away, every class is coached and every movement can be scaled. You will always know what to do and why.",
    ],
    values: [
      { title: "Coached, not crowded", body: "Classes stay small so a coach can see every rep and adjust it for you." },
      { title: "Progress you can feel", body: "Programming builds week to week, so strength and confidence add up." },
      { title: "A place to belong", body: "Members know each other by name. It is the reason most of them stay." },
    ],
  },

  offerings: {
    eyebrow: "Offerings",
    title: "Find the right way to start.",
    body: "New here? Start with the intro offer. Already hooked? Class packs and memberships make it easy to keep going.",
    cta: "Get started",
    unavailable: "Offerings and prices are in the app. Create an account to see what is available and book your first session.",
  },

  howItWorks: {
    eyebrow: "How it works",
    title: "From first click to first class.",
    steps: [
      { title: "Create your account", body: "Sign up in the app with Google, Apple or your email. It takes under a minute." },
      { title: "Pick an offering", body: "Choose an intro offer, class pack or membership and pay securely online." },
      { title: "Book and show up", body: "Reserve a spot on the live schedule. Arrive ten minutes early and we will do the rest." },
    ],
  },

  // Placeholder testimonials: replace with real ones, with the member's permission.
  testimonials: {
    eyebrow: "Members",
    title: "What people say after a few months.",
    items: [
      { quote: "I have never stuck with anything this long. The coaches notice when I am missing and that keeps me honest.", name: "Alex R.", detail: "Member for 2 years" },
      { quote: "I came in nervous and out of shape. Six months later I deadlifted my bodyweight and made real friends.", name: "Priya S.", detail: "Member for 8 months" },
      { quote: "The one-to-one sessions fixed a shoulder problem two physios could not. Worth every penny.", name: "Marcus T.", detail: "Coaching client" },
    ],
  },

  faq: {
    eyebrow: "FAQ",
    title: "Questions, answered.",
    items: [
      { q: "I'm a complete beginner. Is that okay?", a: "Absolutely. Every class is coached and every movement has easier and harder options. Most members started exactly where you are." },
      { q: "What should I bring to my first class?", a: "Comfortable clothes, trainers and a water bottle. We have towels, lockers and all the equipment you need." },
      { q: "How do I book a class?", a: "Create an account in the app, pick an offering, then reserve your spot on the schedule. You can cancel from the app too." },
      { q: "What is your cancellation policy?", a: "Cancel at least 12 hours before class and the session goes back on your package. Later cancellations count as attended." },
      { q: "Do you offer personal training?", a: "Yes. One-to-one appointments with a coach are available as packs. Book them on the same schedule as classes." },
    ],
  },

  contact: {
    eyebrow: "Contact",
    title: "Have a question? Talk to a coach.",
    body: "Tell us a little about yourself and what you are looking for. We reply within one working day.",
    address: "123 Main Street, Springfield",
    hours: ["Mon–Fri 6am–8pm", "Sat–Sun 8am–1pm"],
    phone: "(555) 010-0000",
    email: "hello@example.com",
    form: {
      interestLabel: "What are you interested in?",
      interests: ["Intro offer", "Group classes", "Personal training", "Not sure yet"],
      messageLabel: "Anything we should know?",
      submit: "Send message",
      success: "Thanks! We got your message and will be in touch within one working day.",
      error: "Your message didn't send. Please try again, or call or email us.",
      needContact: "Add an email or a phone number so we can reply.",
    },
  },

  footer: {
    note: "Small-group classes and personal coaching.",
  },

  privacy: {
    title: "Privacy policy",
    updated: "Last updated January 1, 2026",
    sections: [
      {
        heading: "What we collect",
        body: "When you contact us or create an account we collect your name, email address, phone number and anything you choose to tell us. When you book or buy, we keep a record of your bookings and purchases.",
      },
      {
        heading: "How we use it",
        body: "We use your details to reply to you, manage your bookings and packages, and send reminders and studio updates. You can opt out of marketing messages at any time.",
      },
      {
        heading: "Payments",
        body: "Payments are handled by our payment provider on their secure checkout page. We never see or store your card details.",
      },
      {
        heading: "Sharing",
        body: "We do not sell your information. We share it only with the services that run the studio for us, such as our booking system, payment provider and messaging service, and only as needed.",
      },
      {
        heading: "Your choices",
        body: "You can ask us to see, correct or delete the information we hold about you. Contact us using the details below.",
      },
    ],
  },
};
