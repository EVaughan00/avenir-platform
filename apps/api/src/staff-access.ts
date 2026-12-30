import type { Area } from "./types.js";

/**
 * Which RepFlow permissions open each part of the staff area. A person needs one of those listed. Roles are made in
 * RepFlow and are different at every location, so access is decided from a role's permissions, never from its name.
 */
const OPENS: Record<Area, string[]> = {
  clients: ["inbox", "pipeline", "manage_clients"],
  messages: ["inbox"],
  schedule: ["calendar", "manage_schedule"],
  packages: ["manage_packages"],
  team: ["manage_staff"],
  blog: ["marketing"],
};

export const ALL_AREAS = Object.keys(OPENS) as Area[];

export const areasFor = (permissions: string[]): Area[] => ALL_AREAS.filter((area) => OPENS[area].some((p) => permissions.includes(p)));
