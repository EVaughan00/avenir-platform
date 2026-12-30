import { describe, expect, it } from "vitest";
import { changesTo, problemWith, toForm, toRequest } from "@/lib/package-form";
import type { AdminPackage } from "@/lib/types";

const pack: AdminPackage = {
  id: "p1",
  name: "10 Class Pack",
  description: null,
  billing: "one_time",
  interval: null,
  price: { amount: 19950, currency: "usd" },
  paymentPlan: { installments: 2, amount: { amount: 10500, currency: "usd" } },
  sessions: 10,
  durationDays: 90,
  coversAll: false,
  serviceIds: ["s1"],
  listed: true,
  active: true,
  onlineSale: "ready",
  onlineSaleError: null,
  updatedAt: "2026-12-01T00:00:00Z",
};

describe("package form", () => {
  it("round-trips a package through what the person types", () => {
    const form = toForm(pack, "usd");
    expect(form).toMatchObject({ price: "199.50", installments: "2", installmentAmount: "105", sessions: "10" });
    expect(toRequest(form, "usd")).toMatchObject({ price: { amount: 19950, currency: "usd" }, paymentPlan: { installments: 2, amount: 10500 }, sessions: 10, durationDays: 90, serviceIds: ["s1"] });
    expect(changesTo(form, form, "usd")).toEqual({});
  });

  it("sends only what changed, and clears a blanked field", () => {
    const saved = toForm(pack, "usd");
    expect(changesTo(saved, { ...saved, sessions: "", price: "29.99" }, "usd")).toEqual({ sessions: null, price: { amount: 2999, currency: "usd" } });
  });

  it("reads currencies without decimals", () => {
    const yen = toForm({ ...pack, price: { amount: 5000, currency: "jpy" }, paymentPlan: null }, "jpy");
    expect(yen.price).toBe("5000");
    expect(toRequest(yen, "jpy").price).toEqual({ amount: 5000, currency: "jpy" });
  });

  it("names what is missing", () => {
    const form = toForm(pack, "usd");
    expect(problemWith(form)).toBeNull();
    expect(problemWith({ ...form, serviceIds: [] })).toMatch(/can book/);
    expect(problemWith({ ...form, installmentAmount: "" })).toMatch(/payment plan/);
    expect(problemWith({ ...form, billing: "recurring", installmentAmount: "" })).toBeNull();
  });
});
