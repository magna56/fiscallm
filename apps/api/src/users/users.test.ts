import { schema } from "@fiscallm/shared";
import { Hono } from "hono";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearCheckCache, checkRoute } from "../check/route";
import type { AnyDb } from "../ingest/db";
import { freshApp, testDb } from "../test/app";
import { usersRoute } from "./route";

let db: AnyDb;
let appId: string;
let key: string;
const api = () =>
  new Hono().route("/v1/users", usersRoute(() => db)).route("/v1/check", checkRoute(() => db));
const auth = () => ({ authorization: `Bearer ${key}`, "content-type": "application/json" });
const post = (path: string, body: unknown) =>
  api().request(path, { method: "POST", headers: auth(), body: JSON.stringify(body) });
const check = async (userId: string) => (await post("/v1/check", { userId })).json() as Promise<Record<string, unknown>>;

beforeAll(async () => {
  db = await testDb();
});

beforeEach(async () => {
  clearCheckCache();
  ({ appId, key } = await freshApp(db));
  await db.insert(schema.planLimits).values([
    { appId, plan: "free", period: "day", maxRequests: 5 },
    { appId, plan: "team", period: "day", maxRequests: 100 },
  ]);
  // 20 calls today: over the free limit, well under team.
  await db.insert(schema.dailyUserCost).values({
    appId,
    userId: "u",
    day: new Date().toISOString().slice(0, 10),
    requests: 20,
  });
});

describe("POST /v1/users/plan", () => {
  it("setPlan makes check use the manual plan's limit, and clearing restores free", async () => {
    expect(await check("u")).toMatchObject({ allow: false, plan: "free", limitsFrom: "free" });

    const set = await post("/v1/users/plan", { userId: "u", plan: "team" });
    expect(set.status).toBe(200);
    expect(await set.json()).toEqual({ userId: "u", plan: "team", expiresAt: null });
    const allowed = await check("u");
    expect(allowed).toMatchObject({ allow: true, plan: "team", limitsFrom: "team" });
    expect(allowed.limits).toMatchObject([{ period: "day", unit: "requests", limit: 100, used: 20, remaining: 80 }]);

    expect(await (await post("/v1/users/plan", { userId: "u", plan: null })).json()).toEqual({
      userId: "u",
      plan: null,
      expiresAt: null,
    });
    expect(await check("u")).toMatchObject({ allow: false, plan: "free", limitsFrom: "free" });

    // An empty plan clears too.
    await post("/v1/users/plan", { userId: "u", plan: "team" });
    await post("/v1/users/plan", { userId: "u", plan: "  " });
    expect(await check("u")).toMatchObject({ allow: false, plan: "free" });
    expect(await db.select().from(schema.manualPlans)).toEqual([]);
  });

  it("an expired manual plan is ignored by check", async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const set = await post("/v1/users/plan", { userId: "u", plan: "team", expiresAt: past });
    expect(await set.json()).toEqual({ userId: "u", plan: "team", expiresAt: past });
    expect(await check("u")).toMatchObject({ allow: false, plan: "free", limitsFrom: "free" });

    const future = new Date(Date.now() + 86_400_000).toISOString();
    await post("/v1/users/plan", { userId: "u", plan: "team", expiresAt: future });
    expect(await check("u")).toMatchObject({ allow: true, plan: "team", limitsFrom: "team" });
  });

  it("resolves aliases: a plan set via an alias is stored canonical and applies to both", async () => {
    await db.insert(schema.userAliases).values({ appId, alias: "anon-1", canonicalUserId: "u" });
    expect(await (await post("/v1/users/plan", { userId: "anon-1", plan: "team" })).json()).toMatchObject({
      userId: "u",
      plan: "team",
    });
    expect(await check("anon-1")).toMatchObject({ allow: true, plan: "team" });
    expect(await check("u")).toMatchObject({ allow: true, plan: "team" });
    await post("/v1/users/plan", { userId: "anon-1", plan: null });
    expect(await check("u")).toMatchObject({ allow: false, plan: "free" });
  });

  it("rejects a bad key and invalid bodies", async () => {
    expect((await api().request("/v1/users/plan", { method: "POST", body: "{}" })).status).toBe(401);
    expect((await post("/v1/users/plan", { plan: "team" })).status).toBe(400);
    expect((await post("/v1/users/plan", { userId: "u", plan: "team", expiresAt: "soon" })).status).toBe(400);
  });
});
