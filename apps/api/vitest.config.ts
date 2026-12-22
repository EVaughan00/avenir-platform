import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { APP_ENV: "local", REPFLOW_URL: "http://repflow.test", REPFLOW_LOCATION: "template-studio", REPFLOW_APP_KEY: "rfk_test_key", REPFLOW_LEAD_KEY: "rfl_test_key" },
  },
});
