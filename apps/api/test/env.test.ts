import { afterEach, describe, expect, it, vi } from "vitest";

const serviceAccount = { project_id: "studio-prod", client_email: "api@studio-prod.iam.gserviceaccount.com", private_key: "unused" };

const PROD: Record<string, string | undefined> = {
  APP_ENV: undefined,
  FIREBASE_PROJECT_ID: "studio-prod",
  FIREBASE_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(serviceAccount)).toString("base64"),
  REPFLOW_URL: "https://api.repflow.example",
  REPFLOW_LOCATION: "studio",
  REPFLOW_APP_KEY: "",
  REPFLOW_LEAD_KEY: "rfl_abc_def",
  LEAD_INTAKE_SECRET: "prod-lead-intake-secret-000000",
  PUBLIC_API_URL: "https://api.studio.example",
  WEB_BASE_URL: "https://app.studio.example",
  CORS_ORIGINS: "https://app.studio.example,https://studio.example",
};

async function load(vars: Record<string, string | undefined>) {
  vi.resetModules();
  for (const key of ["FIREBASE_AUTH_EMULATOR_HOST", "FIRESTORE_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST", "VERCEL", ...Object.keys(PROD)]) {
    vi.stubEnv(key, undefined);
  }
  for (const [key, value] of Object.entries(vars)) vi.stubEnv(key, value);
  const { env } = await import("../src/config/env.js");
  return env;
}

describe("env", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts the production settings, with APP_ENV unset meaning prod", async () => {
    const env = (await load(PROD))();
    expect(env).toMatchObject({ APP_ENV: "prod", REPFLOW_APP_KEY: undefined, FIREBASE_SERVICE_ACCOUNT: serviceAccount });
    expect(env.CORS_ORIGINS).toEqual(["https://app.studio.example", "https://studio.example"]);
  });

  it("accepts the service account as raw JSON", async () => {
    const env = (await load({ ...PROD, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount) }))();
    expect(env.FIREBASE_SERVICE_ACCOUNT).toEqual(serviceAccount);
  });

  it("refuses production settings that would reach the emulators or a local default", async () => {
    const refused: Record<string, string | undefined>[] = [
      { FIREBASE_SERVICE_ACCOUNT: undefined },
      { FIREBASE_SERVICE_ACCOUNT: "not json" },
      { FIREBASE_PROJECT_ID: "demo-template-studio" },
      { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8406" },
      { FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9619" },
      { REPFLOW_URL: "http://localhost:8811" },
      { PUBLIC_API_URL: "http://localhost:8810" },
      { REPFLOW_LEAD_KEY: undefined },
      { LEAD_INTAKE_SECRET: undefined },
      { LEAD_INTAKE_SECRET: "too-short" },
      { LEAD_INTAKE_SECRET: "local-dev-lead-intake-secret" },
      { REPFLOW_APP_KEY: "rfl_wrong_kind" },
      { APP_ENV: "local", VERCEL: "1" },
    ];
    for (const change of refused) expect(await load({ ...PROD, ...change }), JSON.stringify(change)).toThrow();
  });

  it("fills in the emulators and the RepFlow mock for APP_ENV=local", async () => {
    const env = (await load({ APP_ENV: "local" }))();
    expect(env).toMatchObject({ REPFLOW_URL: "http://localhost:8811", REPFLOW_APP_KEY: "rfk_local_dev", FIREBASE_PROJECT_ID: "demo-template-studio" });
    expect(process.env.FIRESTORE_EMULATOR_HOST).toBe("127.0.0.1:8406");
  });

  it("does not send the mock's keys to a real RepFlow", async () => {
    const env = await load({ APP_ENV: "local", REPFLOW_URL: "https://dev.repflow.example", REPFLOW_LOCATION: "studio", REPFLOW_LEAD_KEY: "rfl_abc_def" });
    expect(env().REPFLOW_APP_KEY).toBeUndefined();
  });
});
