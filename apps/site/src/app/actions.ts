"use server";

import { content } from "@/content";
import { postLead } from "@/lib/api";

/** On an error, `values` holds what was typed so the form can show it again after React resets it. */
export type ContactState = { status: "idle" | "ok" | "error"; message?: string; values?: Record<string, string> };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (data: FormData, name: string, max = 200) => {
  const v = data.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

/** The contact form: creates or updates the lead in RepFlow through the API, which owns follow-up. */
export async function submitContact(_prev: ContactState, data: FormData): Promise<ContactState> {
  const { form } = content.contact;
  const firstName = text(data, "firstName", 80);
  const lastName = text(data, "lastName", 80);
  const email = text(data, "email", 160);
  const phone = text(data, "phone", 40);
  const interest = text(data, "interest");
  const message = text(data, "message", 2000);

  const values = { firstName, lastName, email, phone, interest, message };
  const fail = (message: string): ContactState => ({ status: "error", message, values });

  if (!firstName) return fail("Please add your first name.");
  if (!email && !phone) return fail(form.needContact);
  if (email && !EMAIL.test(email)) return fail("Please check your email address.");

  const fields = [
    { label: form.interestLabel, value: interest },
    { label: form.messageLabel, value: message },
  ].filter((f) => f.value);

  try {
    await postLead({
      firstName,
      lastName: lastName || undefined,
      email: email || undefined,
      phone: phone || undefined,
      source: "Website contact form",
      fields: fields.length ? fields : undefined,
    });
    return { status: "ok", message: form.success };
  } catch (err) {
    console.error("Lead failed", err);
    return fail(form.error);
  }
}
