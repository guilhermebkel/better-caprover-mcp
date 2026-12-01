import { describe, expect, it } from "vitest";
import { CaproverClientAdapter } from "@/Adapters/CapRover/CaproverClientAdapter.ts";

const URL_ENV = process.env.CAPROVER_TEST_URL ?? "http://127.0.0.1:3000";
const PASSWORD_ENV = process.env.CAPROVER_TEST_PASSWORD ?? "captain42";
const APP_NAME = `mcp-it-${Date.now().toString(36)}`;
const PLACEHOLDER_IMAGE = "caprover/caprover-placeholder-app:latest";
const POLL_TIMEOUT_MS = 90_000;
const NET_DATA_TIMEOUT_MS = 240_000;
const PERCENT_MAX = 100;

describe("CaproverClientAdapter against a real CapRover", () => {
  const client = new CaproverClientAdapter({ url: URL_ENV, password: PASSWORD_ENV });

  it("logs in and reads the version", async () => {
    const info = await client.getSystemInfo();

    expect(info.currentVersion).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("refuses a wrong password with a clear message", async () => {
    const wrong = new CaproverClientAdapter({ url: URL_ENV, password: "definitely-wrong" });

    await expect(wrong.getSystemInfo()).rejects.toThrow(
      "CapRover rejected the password. Tell the person to check CAPROVER_PASSWORD.",
    );
  });

  it("creates an app, which then shows in the list", async () => {
    await client.createApp({ appName: APP_NAME, hasPersistentData: false });

    const { apps } = await client.listApps();

    expect(apps.map((app) => app.appName)).toContain(APP_NAME);
  });

  it("refuses to create an app twice and says so", async () => {
    await expect(client.createApp({ appName: APP_NAME, hasPersistentData: false })).rejects.toThrow(
      /CapRover refused the request \(code \d+\): .*exist/i,
    );
  });

  it("sets env vars and reads them back", async () => {
    await client.setEnvVars(APP_NAME, [{ key: "GREETING", value: "hello" }]);

    const { apps } = await client.listApps();

    expect(apps.find((app) => app.appName === APP_NAME)?.envVars).toStrictEqual([{ key: "GREETING", value: "hello" }]);
  });

  it("changes the instance count", async () => {
    await client.setInstanceCount(APP_NAME, 2);

    const { apps } = await client.listApps();

    expect(apps.find((app) => app.appName === APP_NAME)?.instanceCount).toBe(2);
  });

  it("deploys an image and finishes the build in the background", async () => {
    await client.deployImage(APP_NAME, PLACEHOLDER_IMAGE);

    await expect.poll(async () => (await client.getBuildLogs(APP_NAME)).lines.join("\n"), {
      timeout: POLL_TIMEOUT_MS,
    }).toContain("Build has finished successfully!");
  });

  it("reads the app logs without the Docker frame headers", async () => {
    await expect.poll(() => client.getAppLogs(APP_NAME), { timeout: POLL_TIMEOUT_MS }).toMatch(/^\d{4}-\d{2}-\d{2}T/m);
  });

  it("deletes the app", async () => {
    await client.deleteApp(APP_NAME, []);

    const { apps } = await client.listApps();

    expect(apps.map((app) => app.appName)).not.toContain(APP_NAME);
  });

  it("says that NetData is off when it is off", async () => {
    await client.setNetDataEnabled(false);

    await expect(client.listNetDataAlerts("raised")).rejects.toThrow("Turn it on with `set_net_data`");
  });

  it("reads the NetData alerts and the server metrics through the dashboard cookie once NetData runs", async () => {
    await client.setNetDataEnabled(true);

    await expect.poll(async () => (await client.getServerMetrics({ range: { minutes: 1 } })).cpuAveragePercent, {
      timeout: NET_DATA_TIMEOUT_MS,
      interval: 5000,
    }).toBeGreaterThanOrEqual(0);

    const metrics = await client.getServerMetrics({ range: { minutes: 1 } });
    const alerts = await client.listNetDataAlerts("all");

    expect(metrics.ramUsedAveragePercent).toBeLessThanOrEqual(PERCENT_MAX);
    expect(metrics.ramTotalMib).toBeGreaterThan(0);
    expect(alerts.length).toBeGreaterThan(0);
  }, NET_DATA_TIMEOUT_MS + POLL_TIMEOUT_MS);

  it("returns the series of the last minutes, oldest first, with the time of each point", async () => {
    await client.setNetDataEnabled(true);
    const readTimes = async () => {
      const { series } = await client.getServerMetrics({ range: { minutes: 2 }, points: 6 });
      return (series ?? []).map((point) => point.at);
    };

    await expect.poll(readTimes, { timeout: NET_DATA_TIMEOUT_MS, interval: 5000 }).not.toHaveLength(0);

    const times = await readTimes();
    expect(times).toStrictEqual(times.toSorted());
    expect(times.every((time) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.000Z$/.test(time))).toBe(true);
  }, NET_DATA_TIMEOUT_MS + POLL_TIMEOUT_MS);

  it("reads a fixed range and says which one it read", async () => {
    await client.setNetDataEnabled(true);
    const readRange = async () => {
      const toMs = Math.floor(Date.now() / 1000) * 1000;
      const from = new Date(toMs - 2 * 60_000).toISOString();
      const to = new Date(toMs).toISOString();
      const metrics = await client.getServerMetrics({ range: { from, to }, points: 4 });
      return { from, to, metrics };
    };

    await expect.poll(async () => (await readRange()).metrics.series, {
      timeout: NET_DATA_TIMEOUT_MS,
      interval: 5000,
    }).not.toHaveLength(0);

    const { from, to, metrics } = await readRange();
    expect([metrics.windowMinutes, metrics.from, metrics.to]).toStrictEqual([2, from, to]);
  }, NET_DATA_TIMEOUT_MS + POLL_TIMEOUT_MS);

  it("turns NetData off again", async () => {
    await client.setNetDataEnabled(false);

    expect((await client.getNetData()).isEnabled).toBe(false);
  });
});
