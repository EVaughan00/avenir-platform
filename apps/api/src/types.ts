/** The API's response types, as documented in docs/api.md. */

export type Money = { amount: number; currency: string };

export type Business = { name: string; timezone: string; phone: string | null; email: string | null };

export type OfferingKind = "intro" | "class_pack" | "membership" | "appointment";

export type Offering = {
  id: string;
  name: string;
  kind: OfferingKind;
  description: string | null;
  price: Money;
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

export type ClientPackage = { offeringId: string; name: string; remainingSessions: number | null; expiresAt: string | null };

export type Client = {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  status: "lead" | "trial" | "member" | "inactive";
  packages: ClientPackage[];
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

export type Me = { uid: string; email: string | null; displayName: string | null; role: "admin" | "client"; client: Client | null };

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
