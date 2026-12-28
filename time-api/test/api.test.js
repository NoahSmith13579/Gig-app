const { beforeEach, describe, it } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const createApp = require("../src/app");
const setupDb = require("../src/database");

const SECRET = "test-secret-key";
const CLIENT_ID = "test-client-id";
const ORIGIN = "https://ui.example.com";

const cost = {
    id: "cost-1",
    name: "Seeds",
    amount: 10,
    date: "2024-01-01T00:00:00.000Z",
};
const makeProject = (id, ownerid) => ({
    id,
    ownerid,
    name: "Garden",
    description: null,
    owner: "Alex",
    profit: { costs: [], revenues: [] },
    daysWorked: [],
});

// Just enough of a MongoDB collection to exercise the real queries
const makeCollection = (docs) => {
    const matches = (filter) => (doc) =>
        Object.entries(filter).every(([key, value]) => doc[key] === value);
    return {
        find: (filter) => ({ toArray: async () => docs.filter(matches(filter)) }),
        findOne: async (filter) => docs.find(matches(filter)) ?? null,
        insertOne: async (doc) => {
            doc._id = "mongo-id";
            docs.push(doc);
        },
        updateOne: async (filter, { $set }) => {
            const doc = docs.find(matches(filter));
            if (doc) Object.assign(doc, $set);
            return { matchedCount: doc ? 1 : 0 };
        },
        deleteOne: async (filter) => {
            const index = docs.findIndex(matches(filter));
            if (index >= 0) docs.splice(index, 1);
            return { deletedCount: index >= 0 ? 1 : 0 };
        },
    };
};

const signToken = (claims, options) =>
    `Bearer ${jwt.sign(claims, SECRET, { expiresIn: "30m", ...options })}`;

describe("API", () => {
    const alice = signToken({ sub: "alice" });
    let docs;
    let tokenInfo;
    let options;
    let app;

    const send = (method, path, body, auth = alice) => {
        const req = request(app)[method](path);
        if (auth) req.set("Authorization", auth);
        return body === undefined ? req : req.send(body);
    };

    beforeEach(() => {
        docs = [makeProject("alice-1", "alice"), makeProject("bob-1", "bob")];
        tokenInfo = async () => ({
            aud: CLIENT_ID,
            sub: "google-user-1",
            email: "alex@example.com",
        });
        options = {
            database: setupDb({ collection: () => makeCollection(docs) }),
            oauthClient: { getTokenInfo: (token) => tokenInfo(token) },
            secretKey: SECRET,
            googleClientId: CLIENT_ID,
            allowedOrigins: [ORIGIN],
        };
        app = createApp(options);
    });

    it("returns a health response", async () => {
        const response = await request(app).get("/");
        assert.equal(response.status, 200);
        assert.equal(response.text, "Hello World");
    });

    it("refuses to start without its security settings", () => {
        for (const key of ["secretKey", "googleClientId", "allowedOrigins"]) {
            assert.throws(() => createApp({ ...options, [key]: undefined }));
        }
    });

    it("only allows configured origins", async () => {
        const allowed = await request(app).get("/").set("Origin", ORIGIN);
        assert.equal(allowed.headers["access-control-allow-origin"], ORIGIN);

        const other = await request(app)
            .get("/")
            .set("Origin", "https://evil.example.com");
        assert.equal(other.headers["access-control-allow-origin"], undefined);
    });

    it("rejects every project route without a valid token", async () => {
        const badTokens = [
            null,
            "Token invalid",
            "Bearer invalid",
            signToken({ sub: "alice" }, { expiresIn: -10 }),
            signToken({ email: "no-subject@example.com" }),
            `Bearer ${jwt.sign({ sub: "alice" }, "another-secret")}`,
            `Bearer ${jwt.sign({ sub: "alice" }, null, { algorithm: "none" })}`,
        ];
        const routes = [
            ["get", "/api/projects"],
            ["post", "/api/projects"],
            ["get", "/api/projects/alice-1"],
            ["put", "/api/projects/alice-1"],
            ["delete", "/api/projects/alice-1"],
        ];
        const before = structuredClone(docs);
        for (const token of badTokens) {
            for (const [method, path] of routes) {
                const response = await send(method, path, undefined, token);
                assert.equal(response.status, 401, `${method} ${path} ${token}`);
            }
        }
        assert.deepEqual(docs, before);
    });

    it("lists only the user's own projects", async () => {
        const response = await send("get", "/api/projects");
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { content: [docs[0]], success: true });
    });

    it("hides other users' projects exactly like missing ones", async () => {
        const before = structuredClone(docs);
        const update = { profit: { costs: [], revenues: [] }, daysWorked: [] };
        for (const id of ["bob-1", "missing"]) {
            const path = `/api/projects/${id}`;
            assert.equal((await send("get", path)).status, 404);
            assert.equal((await send("put", path, update)).status, 404);
            assert.equal((await send("delete", path)).status, 404);
        }
        assert.deepEqual(docs, before);
    });

    it("creates projects owned by the logged in user", async () => {
        const response = await send("post", "/api/projects", {
            id: "chosen-id",
            ownerid: "bob",
            isAdmin: true,
            name: "Workshop",
            owner: "Alex",
        });

        assert.equal(response.status, 200);
        const { id, ...content } = response.body.content;
        assert.match(id, /^[0-9a-f-]{36}$/i);
        assert.deepEqual(content, {
            ownerid: "alice",
            name: "Workshop",
            description: null,
            owner: "Alex",
            profit: { costs: [], revenues: [] },
            daysWorked: [],
        });
        assert.equal(docs.at(-1).id, id);
        assert.equal(docs.at(-1).ownerid, "alice");
    });

    it("gets a project by ID", async () => {
        const response = await send("get", "/api/projects/alice-1");
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { success: true, content: docs[0] });
    });

    it("updates only the project in the URL, and only editable fields", async () => {
        const bobBefore = structuredClone(docs[1]);
        for (const id of ["bob-1", { $ne: null }]) {
            const response = await send("put", "/api/projects/alice-1", {
                id,
                _id: "mongo-id",
                ownerid: "bob",
                profit: { costs: [{ ...cost, extra: 1 }], revenues: [] },
                daysWorked: [],
            });
            assert.equal(response.status, 200);
            assert.deepEqual(response.body.content, {
                ...makeProject("alice-1", "alice"),
                profit: { costs: [cost], revenues: [] },
            });
            assert.deepEqual(docs[0], response.body.content);
            assert.deepEqual(docs[1], bobBefore);
        }
    });

    it("rejects invalid project data", async () => {
        const update = (costs) => ({
            profit: { costs, revenues: [] },
            daysWorked: [],
        });
        const cases = [
            ["post", "/api/projects", undefined],
            ["post", "/api/projects", "{bad json"],
            ["post", "/api/projects", "null"],
            ["post", "/api/projects", { name: "", owner: "Alex" }],
            ["post", "/api/projects", { name: { $gt: "" }, owner: "Alex" }],
            ["put", "/api/projects/alice-1", undefined],
            ["put", "/api/projects/alice-1", {}],
            ["put", "/api/projects/alice-1", update("none")],
            ["put", "/api/projects/alice-1", update([null])],
            ["put", "/api/projects/alice-1", update([{ ...cost, amount: "1" }])],
            ["put", "/api/projects/alice-1", update([{ ...cost, date: "x" }])],
        ];
        const before = structuredClone(docs);
        for (const [method, path, body] of cases) {
            const response = await send(method, path, body);
            assert.equal(response.status, 400, JSON.stringify(body));
        }
        assert.deepEqual(docs, before);
    });

    it("deletes the user's projects", async () => {
        const response = await send("delete", "/api/projects/alice-1");
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { success: true });
        assert.deepEqual(
            docs.map(({ id }) => id),
            ["bob-1"]
        );
    });

    const login = (body = JSON.stringify("google-token")) =>
        request(app).post("/api/auth/google").type("text").send(body);

    it("issues a token that works for project requests after a Google login", async () => {
        const response = await login();
        assert.equal(response.status, 200);
        const payload = jwt.verify(response.body.content, SECRET);
        assert.equal(payload.sub, "google-user-1");
        assert.equal(payload.name, "alex");
        assert.equal(payload.email, "alex@example.com");
        assert.equal(payload.exp - payload.iat, 30 * 60);

        const auth = `Bearer ${response.body.content}`;
        const projects = await send("get", "/api/projects", undefined, auth);
        assert.deepEqual(projects.body.content, []);
    });

    it("rejects Google tokens that are invalid or issued to another app", async () => {
        tokenInfo = async () => ({
            aud: "another-app",
            sub: "alice",
            email: "alice@example.com",
        });
        assert.equal((await login()).status, 401);

        tokenInfo = async () => {
            throw Object.assign(new Error("bad"), { response: { status: 400 } });
        };
        assert.equal((await login()).status, 401);

        tokenInfo = async () => {
            throw new Error("Google is unreachable");
        };
        assert.equal((await login()).status, 500);

        assert.equal((await login("{}")).status, 400);
    });

    it("renews tokens without extending the session past 30 minutes", async () => {
        const iat = Math.floor(Date.now() / 1000) - 25 * 60;
        const auth = signToken({ sub: "alice", iat });

        const response = await send("post", "/api/auth/renew", undefined, auth);
        assert.equal(response.status, 200);
        const renewed = jwt.verify(response.body.content, SECRET);
        assert.equal(renewed.sub, "alice");
        assert.equal(renewed.exp, iat + 30 * 60);

        for (const bad of [null, "Token invalid", "Bearer invalid"]) {
            const rejected = await send("post", "/api/auth/renew", undefined, bad);
            assert.equal(rejected.status, 401);
        }
    });

    it("limits login attempts, and project requests per user", async () => {
        app = createApp({ ...options, loginLimit: 1, projectLimit: 1 });
        assert.equal((await login()).status, 200);
        assert.equal((await login()).status, 429);

        assert.equal((await send("get", "/api/projects")).status, 200);
        assert.equal((await send("get", "/api/projects")).status, 429);
        const bob = signToken({ sub: "bob" });
        const other = await send("get", "/api/projects", undefined, bob);
        assert.equal(other.status, 200);
    });
});
