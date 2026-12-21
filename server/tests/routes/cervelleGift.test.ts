import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "../../src/index";
import { prisma } from "../../src/db";
import { signAccessToken } from "../../src/lib/jwt";
import { authHeader, signup } from "../helpers";

describe("Cervelle — cadeau du jour (aurore boréale offerte 24 h)", () => {
  afterEach(() => vi.useRealTimers());

  it("lends the aurora for the day, lets it be bought to keep, and takes it off afterwards", async () => {
    const { accessToken, user } = await signup(app);
    let auth = authHeader(accessToken);
    const at = (iso: string) => {
      vi.useFakeTimers({ toFake: ["Date"], now: new Date(iso) });
      auth = authHeader(signAccessToken({ sub: user.id, email: user.email }));
    };
    const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Jules", level: "primaire" })).body.learner.id as string;
    const url = `/cervelle/learners/${learnerId}`;
    const aurora = async () => (await request(app).get(`${url}/shop`).set(auth)).body.items.find((i: { id: string }) => i.id === "aurore");

    // Saturday evening: not yet.
    at("2026-12-12T20:00:00Z");
    expect(await aurora()).toMatchObject({ owned: false, gift: null });
    expect((await request(app).post(`${url}/shop/aurore/equip`).set(auth)).status).toBe(400);
    expect((await request(app).get(`${url}/home`).set(auth)).body.gift).toBeNull();

    // Sunday 8 h (Paris): free to wear, announced on the home screen.
    at("2026-12-13T07:00:00Z");
    expect(await aurora()).toMatchObject({ owned: true, gift: { until: "2026-12-14T07:00:00Z" }, equipped: false });
    expect((await request(app).get(`${url}/home`).set(auth)).body.gift).toMatchObject({ item: "aurore", name: "Aurore boréale", until: "2026-12-14T07:00:00Z", wearing: false });
    const worn = await request(app).post(`${url}/shop/aurore/equip`).set(auth);
    expect(worn.status).toBe(200);
    expect(worn.body.learner.equipped).toEqual(["aurore"]);
    expect((await request(app).get(`${url}/home`).set(auth)).body.gift.wearing).toBe(true);

    // Monday 8 h: gone again, and back for sale.
    at("2026-12-14T07:00:00Z");
    expect(await aurora()).toMatchObject({ owned: false, gift: null, equipped: false });
    expect((await request(app).get(`${url}/home`).set(auth)).body.learner.equipped).toEqual([]);
    expect((await request(app).post(`${url}/shop/aurore/equip`).set(auth)).status).toBe(400);
  });

  it("can be bought during the gift day to keep it", async () => {
    const { accessToken, user } = await signup(app);
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T10:00:00Z") });
    let auth = authHeader(signAccessToken({ sub: user.id, email: user.email }));
    const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Edouard", level: "primaire" })).body.learner.id as string;
    const url = `/cervelle/learners/${learnerId}`;
    await prisma.learner.update({ where: { id: learnerId }, data: { coins: 1500 } });
    const bought = await request(app).post(`${url}/shop/aurore/buy`).set(auth);
    expect(bought.status).toBe(200);
    expect(bought.body.learner).toMatchObject({ coins: 0, owned: ["aurore"], equipped: ["aurore"] });
    expect((await request(app).get(`${url}/home`).set(auth)).body.gift).toBeNull();
    vi.setSystemTime(new Date("2026-12-20T10:00:00Z"));
    auth = authHeader(signAccessToken({ sub: user.id, email: user.email }));
    expect((await request(app).get(`${url}/home`).set(auth)).body.learner.equipped).toEqual(["aurore"]);
  });
});
