const KEY = "link_code";

/** Keeps the code of a personal link while the person signs in, in this tab only. */
export function keepLinkCode(code: string) {
  sessionStorage.setItem(KEY, code);
}

/** The kept code, which is then forgotten. */
export function takeLinkCode(): string | null {
  const code = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return code;
}
