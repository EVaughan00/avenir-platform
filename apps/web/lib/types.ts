/** Shapes from docs/api.md. */

export type Money = { amount: number; currency: string };

export type Business = { name: string; timezone: string; phone: string | null; email: string | null };

export type Offering = {
  id: string;
  name: string;
  kind: "intro" | "class_pack" | "membership" | "appointment";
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

export type RosterSession = Session & { attendees: { clientId: string; name: string }[] };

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

export type Me = { uid: string; email: string | null; displayName: string | null; role: "admin" | "client"; client: Client | null };

export type AdminBlogPostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  authorName: string;
  tags: string[];
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminBlogPost = AdminBlogPostSummary & {
  /** Sanitized by the API. */
  contentHtml: string;
  metaTitle: string | null;
  metaDescription: string | null;
};
