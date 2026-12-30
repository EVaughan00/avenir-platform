const KEY = "link_code";

/** Keeps the code of a personal link while the person signs in, in this tab only. */
export const keepLinkCode = (code: string) => sessionStorage.setItem(KEY, code);
export const keptLinkCode = () => sessionStorage.getItem(KEY);
export const forgetLinkCode = () => sessionStorage.removeItem(KEY);
