// Teacher-owned fixture for exercising the published tests, never learner starter source.
import { createServer } from "node:http";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import mongoose from "mongoose";
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}
const hash = (value) => createHash("sha256").update(value).digest("hex");
const passwordMatches = (password, encoded) => {
  const [salt, digest] = encoded.split(":");
  return timingSafeEqual(
    scryptSync(password, salt, 32),
    Buffer.from(digest, "hex"),
  );
};
export async function createApp({ repository: r, now, deliver }) {
  return {
    listen(port, host) {
      return createServer(async (req, res) => {
        const send = (status, body) => {
          res.writeHead(status, { "content-type": "application/json" });
          res.end(body ? JSON.stringify(body) : undefined);
        };
        const error = (status, message) =>
          send(status, { error: { code: String(status), message } });
        const publicAccount = (a) =>
          Object.fromEntries(
            [
              "id",
              "name",
              "email",
              "role",
              "verified",
              "approval",
              "active",
            ].map((k) => [k, a[k]]),
          );
        const issue = async (kind, account, minutes) => {
          const token = randomBytes(24).toString("hex");
          await r.putToken({
            tokenHash: hash(token),
            accountId: account.id,
            kind,
            expiresAt: now() + minutes * 60000,
          });
          return token;
        };
        try {
          let raw = "";
          for await (const chunk of req) raw += chunk;
          const body = raw ? JSON.parse(raw) : {},
            path = req.url;
          const bearer = req.headers.authorization?.slice(7),
            session = bearer ? await r.getToken(hash(bearer)) : null;
          const actor =
            session?.kind === "session" &&
            !session.revokedAt &&
            session.expiresAt > now()
              ? await r.getAccount(session.accountId)
              : null;
          const current =
            actor?.active && actor.verified && actor.approval === "approved"
              ? actor
              : null;
          const normalize = (email) =>
            String(email || "")
              .trim()
              .toLowerCase();
          if (path === "/api/auth/register" && req.method === "POST") {
            if (
              !["alumni", "student"].includes(body.role) ||
              !body.name?.trim() ||
              body.name.length > 80 ||
              body.password?.length < 12 ||
              body.password?.length > 128 ||
              !normalize(body.email).includes("@")
            )
              return error(400, "Invalid fields");
            if (await r.findByEmail(normalize(body.email)))
              return error(409, "Email exists");
            const account = {
              id: randomBytes(12).toString("hex"),
              name: body.name.trim(),
              email: normalize(body.email),
              passwordHash: await hashPassword(body.password),
              role: body.role,
              verified: false,
              approval: "pending",
              active: true,
            };
            await r.saveAccount(account);
            await deliver({
              kind: "verify",
              email: account.email,
              token: await issue("verify", account, 1440),
            });
            return send(201, { account: publicAccount(account) });
          }
          if (path === "/api/auth/verify" && req.method === "POST") {
            const record = await r.consumeToken(hash(body.token || ""), now());
            if (!record || record.kind !== "verify")
              return error(400, "Invalid token");
            const account = await r.getAccount(record.accountId);
            await r.saveAccount({ ...account, verified: true });
            return send(204);
          }
          if (path === "/api/auth/login" && req.method === "POST") {
            const account = await r.findByEmail(normalize(body.email));
            if (
              !account?.active ||
              !account.verified ||
              account.approval !== "approved" ||
              !passwordMatches(body.password, account.passwordHash)
            )
              return error(401, "Invalid credentials");
            return send(200, {
              account: publicAccount(account),
              token: await issue("session", account, 1440),
            });
          }
          if (path === "/api/auth/forgot" && req.method === "POST") {
            const account = await r.findByEmail(normalize(body.email));
            if (account?.active)
              await deliver({
                kind: "reset",
                email: account.email,
                token: await issue("reset", account, 15),
              });
            return send(202, {
              message: "If eligible, reset instructions have been sent.",
            });
          }
          if (path === "/api/auth/reset" && req.method === "POST") {
            if (body.password?.length < 12 || body.password?.length > 128)
              return error(400, "Invalid password");
            const record = await r.consumeToken(hash(body.token || ""), now());
            if (!record || record.kind !== "reset")
              return error(400, "Invalid token");
            const account = await r.getAccount(record.accountId);
            await r.saveAccount({
              ...account,
              passwordHash: await hashPassword(body.password),
            });
            await r.revokeSessions(account.id, now());
            return send(204);
          }
          if (
            path === "/api/auth/me" ||
            path === "/api/auth/logout" ||
            path.startsWith("/api/admin/")
          ) {
            if (!current) return error(401, "Sign in required");
            if (path === "/api/auth/me")
              return send(200, { account: publicAccount(current) });
            if (path === "/api/auth/logout") {
              await r.putToken({ ...session, revokedAt: now() });
              return send(204);
            }
            if (!["staff", "admin"].includes(current.role))
              return error(403, "Staff required");
            if (path === "/api/admin/pending")
              return send(200, {
                accounts: (await r.listPending()).map(publicAccount),
              });
            const match = path.match(
              /^\/api\/admin\/accounts\/([^/]+)\/(approval|deactivate)$/,
            );
            if (match) {
              const account = await r.getAccount(match[1]);
              if (!account) return error(404, "Not found");
              const updated =
                match[2] === "approval"
                  ? {
                      ...account,
                      approval:
                        body.decision === "approve" ? "approved" : "rejected",
                    }
                  : { ...account, active: false };
              await r.saveAccount(updated);
              if (!updated.active) await r.revokeSessions(account.id, now());
              return send(200, { account: publicAccount(updated) });
            }
          }
          return error(404, "Not found");
        } catch (e) {
          return error(e.status || 500, "Request failed");
        }
      }).listen(port, host);
    },
  };
}
export async function createRepository(uri) {
  const connection = await mongoose.createConnection(uri).asPromise();
  const schema = new mongoose.Schema({
    name: { type: String, required: true },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: String,
    role: { type: String, enum: ["alumni", "student", "staff", "admin"] },
    verified: Boolean,
    approval: String,
    active: Boolean,
  });
  const accounts = connection.model("Account", schema);
  await accounts.init();
  return { connection, accounts, close: () => connection.close() };
}
