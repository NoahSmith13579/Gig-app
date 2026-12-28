require("dotenv").config();

const { MongoClient } = require("mongodb");
const setupDb = require("./database");
const createApp = require("./app");

const PORT = process.env.PORT || 4001;
const DEFAULT_ORIGINS =
    "https://noahsmith13579.github.io,http://localhost:3000";
const mongo = new MongoClient(process.env.MONGO_ATLAS_CONNECTION_STRING);

const asyncMain = async () => {
    await mongo.connect();
    console.log("Connected successfully to mongo");

    const database = setupDb(mongo.db("gigapp"));
    const app = createApp({
        database,
        secretKey: process.env.SECRET_KEY,
        googleClientId: process.env.GOOGLE_OAUTH_CLIENT_ID,
        allowedOrigins: (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS)
            .split(",")
            .map((origin) => origin.trim()),
        trustProxyHops: Number(process.env.TRUST_PROXY_HOPS) || 0,
    });

    app.listen(PORT, () => {
        console.log(`Listening on: ${PORT}`);
    });
};

asyncMain().catch((err) => {
    console.error(err);
    process.exitCode = 1;
});
