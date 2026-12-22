"use server";

import { checkBotId } from "botid/server";
import { content } from "@/content";
import { postLead } from "@/lib/api";
import { siteHosts } from "@/lib/env";

export type ContactField = "name" | "email" | "phone" | "business" | "need" | "message";

/** On an error, `values` holds what was typed so the form can show it again after React resets it. */
export type ContactState = { status: "idle" | "ok" | "error"; message?: string; values?: Partial<Record<ContactField, string>> };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Match the API's lead limits so a lead it would reject gets a fixable message here instead.
const NAME_MAX = 100;
const PHONE = /^.{7,30}$/;
const text = (data: FormData, name: string, max = 200) => {
  const v = data.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

/** BotID's verdict for the current request. If the check itself fails, the enquiry goes through rather than losing a real lead. */
async function isBot() {
  try {
    const { isBot } = await checkBotId({ advancedOptions: { extraAllowedHosts: siteHosts } });
    return isBot;
  } catch (err) {
    console.error("BotID check failed; accepting the enquiry", err);
    return false;
  }
}

/** The enquiry form: creates or updates the lead in Avenir's RepFlow through the API, which owns follow-up. */
export async function submitContact(_prev: ContactState, data: FormData): Promise<ContactState> {
  const { form } = content.contact;
  // Bots get the same answer as a person, so they learn nothing, and no lead is created.
  if (await isBot()) {
    console.warn("Enquiry dropped: BotID classified the request as a bot");
    return { status: "ok", message: form.success };
  }
  if (text(data, "website")) return { status: "ok", message: form.success };
  const name = text(data, "name", 120);
  const email = text(data, "email", 160);
  const phone = text(data, "phone", 40);
  const business = text(data, "business", 120);
  const need = text(data, "need");
  const message = text(data, "message", 2000);

  const values = { name, email, phone, business, need, message };
  const fail = (message: string): ContactState => ({ status: "error", message, values });

  if (!name) return fail(form.needName);
  if (!email) return fail(form.needEmail);
  if (!EMAIL.test(email)) return fail(form.badEmail);
  if (phone && !PHONE.test(phone)) return fail(form.badPhone);

  // RepFlow keeps first and last name apart; everything after the first word is the last name.
  const [firstName, ...rest] = name.split(/\s+/);
  const fields = [
    { label: form.businessLabel, value: business },
    { label: form.needLabel, value: need },
    { label: form.messageLabel, value: message },
  ].filter((f) => f.value);

  try {
    await postLead({
      firstName: firstName.slice(0, NAME_MAX),
      lastName: rest.join(" ").slice(0, NAME_MAX) || undefined,
      email,
      phone: phone || undefined,
      source: "Avenir website",
      fields: fields.length ? fields : undefined,
    });
    return { status: "ok", message: form.success };
  } catch (err) {
    console.error("Lead failed", err);
    return fail(form.error);
  }
}
