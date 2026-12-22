import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { APP_ENV: "local", REPFLOW_URL: "http://repflow.test", REPFLOW_KEY: "rfl_test_key" },
  },
});
