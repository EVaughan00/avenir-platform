/** The API's response types, as documented in docs/api.md. */

export type Money = { amount: number; currency: string };

export type Business = { name: string; timezone: string; phone: string | null; email: string | null };

export type OfferingKind = "intro" | "class_pack" | "membership" | "appointment";

export type BillingInterval = "week" | "month" | "year";

export type PaymentPlan = { installments: number; amount: Money };

export type Offering = {
  id: string;
  name: string;
  kind: OfferingKind;
  description: string | null;
  price: Money;
  /** How often a membership charges `price`; null for a single payment. */
  interval: BillingInterval | null;
  /** Paying in monthly installments instead of at once. */
  paymentPlan: PaymentPlan | null;
  sessions: number | null;
  durationDays: number | null;
};

export type Session = {
  id: string;
  kind: "class" | "appointment";
  name: string;
  startsAt: string;
  endsAt: string;
  staffName: string | null;
  location: string | null;
  capacity: number;
  spotsLeft: number;
};

export type ClientPackage = {
  /** The checkout's id, for a package bought at checkout. */
  id: string;
  offeringId: string;
  name: string;
  remainingSessions: number | null;
  expiresAt: string | null;
  /** Whether a running membership renews; null for anything else. */
  renews: boolean | null;
  /** The next charge, or the end of a membership that no longer renews. */
  renewsAt: string | null;
};

/** What the client holds, in words RepFlow writes for them. */
export type Membership = {
  state: "starting" | "active" | "canceling" | "past_due" | "paused" | "ended";
  name: string | null;
  label: string;
  detail: string | null;
  action: "none" | "update_card" | "contact";
  /** Whether the processor's card page can open. */
  canUpdateCard: boolean;
};

export type Client = {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  status: "lead" | "trial" | "member" | "inactive";
  packages: ClientPackage[];
  membership: Membership | null;
};

export type Booking = {
  id: string;
  sessionId: string;
  kind: "class" | "appointment";
  name: string;
  startsAt: string;
  endsAt: string;
  status: "booked" | "cancelled";
};

export type Attendee = { clientId: string; name: string };

/** A part of the staff area (`staff-access.ts`). */
export type Area = "clients" | "messages" | "schedule" | "packages" | "team" | "blog";

/** Whether the account is linked to a client, and what to tell a client whose account is not. */
export type ClientLink = { status: "linked" | "no_email" | "verify_email" | "needs_help" | "unlinked" | "none"; message: string | null };

export type Me = {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: "admin" | "staff" | "client";
  areas: Area[];
  staff: { id: string; roleName: string } | null;
  client: Client | null;
  clientLink: ClientLink;
};

/** An app account, as staff see it. */
export type Account = { uid: string; email: string | null; displayName: string | null };

export type AccountToLink = Account & { status: "needs_help" | "unlinked" };

export type LinkInvite = { url: string; expiresAt: string };

export type TeamMember = { id: string; name: string; email: string; roleName: string; active: boolean; areas: Area[]; account: Account | null };

export type Service = { id: string; name: string; kind: "class" | "appointment" };

export type AdminPackage = {
  id: string;
  name: string;
  description: string | null;
  billing: "one_time" | "recurring";
  interval: BillingInterval | null;
  price: Money | null;
  paymentPlan: PaymentPlan | null;
  sessions: number | null;
  durationDays: number | null;
  coversAll: boolean;
  serviceIds: string[];
  /** Whether clients see it for sale. */
  listed: boolean;
  /** False once archived. */
  active: boolean;
  onlineSale: "ready" | "pending" | "changed" | "error" | "off" | "no_price" | "hidden_price";
  onlineSaleError: string | null;
  updatedAt: string;
};

export type BlogPostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  authorName: string;
  tags: string[];
  publishedAt: string | null;
  updatedAt: string;
};

export type BlogPost = BlogPostSummary & { contentHtml: string; metaTitle: string; metaDescription: string };

export type AdminBlogPostSummary = BlogPostSummary & { status: "draft" | "published"; createdAt: string };

export type AdminBlogPost = AdminBlogPostSummary & {
  contentHtml: string;
  metaTitle: string | null;
  metaDescription: string | null;
};

export type Lead = {
  firstName: string;
  lastName?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  source: string;
  fields?: { label: string; value: string }[] | undefined;
};

export type SentSms = { id: string; clientId: string; to: string; body: string; sentAt: string };
