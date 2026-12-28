const { randomUUID } = require("crypto");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const cors = require("cors");
const asyncHandler = require("express-async-handler");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const morgan = require("morgan");
const {
    BadRequestError,
    parseNewProject,
    parseProjectUpdate,
} = require("./validation");

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

const parseBody = (req) => {
    if (typeof req.body !== "string" || req.body.length === 0) {
        throw new BadRequestError("No request body");
    }
    try {
        return JSON.parse(req.body);
    } catch (err) {
        throw new BadRequestError("Request body is not valid JSON");
    }
};

const createApp = ({
    database,
    secretKey,
    googleClientId,
    allowedOrigins,
    oauthClient = new OAuth2Client(googleClientId),
    trustProxyHops = 0,
    loginLimit = 100,
    projectLimit = 1000,
}) => {
    if (!secretKey) throw new Error("secretKey is required");
    if (!googleClientId) throw new Error("googleClientId is required");
    if (!allowedOrigins?.length) throw new Error("allowedOrigins is required");

    const app = express();
    app.disable("x-powered-by");
    app.set("trust proxy", trustProxyHops);

    const limiter = (options) =>
        rateLimit({
            windowMs: RATE_LIMIT_WINDOW_MS,
            standardHeaders: true,
            legacyHeaders: false,
            message: {
                message: "Too many requests. Please try again later.",
                success: false,
                content: null,
            },
            ...options,
        });

    const verifyToken = (token) => {
        const user = jwt.verify(token, secretKey, { algorithms: ["HS256"] });
        // Guards the ownership checks: a missing id must never match a project.
        if (typeof user.sub !== "string" || user.sub === "") {
            throw new Error("Token has no subject");
        }
        return user;
    };

    const requireUser = (req, res, next) => {
        const [scheme, token, ...rest] = (
            req.headers["authorization"] ?? ""
        ).split(" ");
        try {
            if (scheme.toLowerCase() !== "bearer" || !token || rest.length) {
                throw new Error("Malformed authorization header");
            }
            req.user = verifyToken(token);
        } catch (err) {
            res.status(401).send({
                message: "Please log in.",
                success: false,
                content: null,
            });
            return;
        }
        next();
    };

    app.use(morgan("dev"));
    app.use(cors({ origin: allowedOrigins }));

    app.get("/", (req, res) => {
        res.send("Hello World");
    });

    // Authenticate before reading the body, and limit per user rather than IP.
    app.use(
        "/api/projects",
        requireUser,
        limiter({ limit: projectLimit, keyGenerator: (req) => req.user.sub })
    );
    app.use(express.text({ type: "*/*" }));

    app.get(
        "/api/projects",
        asyncHandler(async (req, res) => {
            const projects = await database.getProjects(req.user.sub);

            res.send({
                content: projects,
                success: true,
            });
        })
    );

    app.post(
        "/api/projects",
        asyncHandler(async (req, res) => {
            const project = {
                ...parseNewProject(parseBody(req)),
                id: randomUUID(),
                ownerid: req.user.sub,
            };

            await database.createProject(project);

            res.send({
                success: true,
                content: project,
            });
        })
    );

    // Other users' projects get the same 404 as missing ones, so responses
    // don't reveal which ids exist.
    app.get(
        "/api/projects/:projectId",
        asyncHandler(async (req, res) => {
            const project = await database.getProject(
                req.params.projectId,
                req.user.sub
            );

            if (!project) {
                res.status(404).end();
                return;
            }

            res.send({
                success: true,
                content: project,
            });
        })
    );

    app.put(
        "/api/projects/:projectId",
        asyncHandler(async (req, res) => {
            const { projectId } = req.params;
            const changes = parseProjectUpdate(parseBody(req));
            const project = await database.getProject(projectId, req.user.sub);

            // Only the id in the URL is used. Any id in the body is ignored.
            if (
                !project ||
                !(await database.updateProject(
                    projectId,
                    req.user.sub,
                    changes
                ))
            ) {
                res.status(404).end();
                return;
            }

            res.send({ success: true, content: { ...project, ...changes } });
        })
    );

    app.delete(
        "/api/projects/:projectId",
        asyncHandler(async (req, res) => {
            const deleted = await database.deleteProject(
                req.params.projectId,
                req.user.sub
            );

            if (!deleted) {
                res.status(404).end();
                return;
            }

            res.send({ success: true });
        })
    );

    app.post(
        "/api/auth/google",
        limiter({ limit: loginLimit }),
        asyncHandler(async (req, res) => {
            const accessToken = parseBody(req);
            if (typeof accessToken !== "string" || accessToken === "") {
                throw new BadRequestError("Expected a Google access token");
            }

            let info;
            try {
                info = await oauthClient.getTokenInfo(accessToken);
            } catch (err) {
                const status = err.response?.status;
                if (!(status >= 400 && status < 500)) throw err;
                info = null; // Google rejected the token
            }

            // The token must have been issued to this app. Otherwise any other
            // app a user signs in to could use their token to log in as them.
            if (info?.aud !== googleClientId || !info.sub || !info.email) {
                res.status(401).send({
                    message: "Google login could not be verified.",
                    success: false,
                    content: null,
                });
                return;
            }

            const { sub, email } = info;
            const newToken = jwt.sign(
                { sub, name: email.split("@")[0], email },
                secretKey,
                { algorithm: "HS256", expiresIn: "30m" }
            );

            res.send({ success: true, content: newToken });
        })
    );

    app.post("/api/auth/renew", requireUser, (req, res) => {
        // iat is kept, and expiresIn counts from it, so renewing never extends
        // a session past 30 minutes from login.
        const { exp, ...claims } = req.user;
        const newToken = jwt.sign(claims, secretKey, {
            algorithm: "HS256",
            expiresIn: "30m",
        });
        res.send({ content: newToken, success: true });
    });

    app.use((err, req, res, next) => {
        if (res.headersSent) {
            console.error(err.stack);
            return next(err);
        }
        // Client errors, from validation or the body parser (e.g. too large)
        if (err.status >= 400 && err.status < 500) {
            res.status(err.status).send({
                message: err.message,
                success: false,
                content: null,
            });
            return;
        }
        console.error(err.stack);
        res.status(500).send({
            message: "An internal server error occured.",
            success: false,
            content: null,
        });
    });

    return app;
};

module.exports = createApp;
