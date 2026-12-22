import { initBotId } from "botid/client/core";

// The enquiry form's server action posts to the page it sits on: the home page, under the base path.
const homePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim().replace(/\/+$/, "") || "/";

// BotID attaches its challenge headers to this request, and `submitContact` checks them.
initBotId({
  protect: [{ path: homePath, method: "POST" }],
});
