/* (c) DECAN KONNECT - Lenny. All rights reserved. */
"use strict";

const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const pino = require("pino");
const { createPairing } = require("./lib/pairer");
const { silenceSignalNoise } = require("./lib/sessionhealer");

const publicFiles = new Map([
  ["/", [path.join(__dirname, "public", "index.html"), "text/html; charset=utf-8"]],
  ["/styles.css", [path.join(__dirname, "public", "styles.css"), "text/css; charset=utf-8"]],
  ["/assets/bot.png", [path.join(__dirname, "assets", "bot.png"), "image/png"]],
  ["/assets/bot.jpg", [path.join(__dirname, "assets", "bot.jpg"), "image/jpeg"]],
  [
    "/assets/fonts/Poppins-Bold.ttf",
    [path.join(__dirname, "assets", "fonts", "Poppins-Bold.ttf"), "font/ttf"],
  ],
]);

function pick(module, name) {
  return module[name] ?? module.default?.[name];
}

function createBaileysApi(module) {
  const api = Object.fromEntries(
    [
      "initAuthCreds",
      "Curve",
      "BufferJSON",
      "Browsers",
      "DisconnectReason",
      "makeCacheableSignalKeyStore",
      "fetchLatestBaileysVersion",
    ].map((name) => [name, pick(module, name)]),
  );
  api.makeWASocket =
    typeof module.default === "function"
      ? module.default
      : module.default?.default || module.makeWASocket;
  return api;
}

function send(response, status, body, contentType = "application/json; charset=utf-8") {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store",
  });
  response.end(
    Buffer.isBuffer(body)
      ? body
      : typeof body === "string"
        ? body
        : JSON.stringify(body),
  );
}

async function main() {
  const baileys = await import("@whiskeysockets/baileys");
  const api = createBaileysApi(baileys);
  const logger = pino({ level: "warn" });
  silenceSignalNoise(logger);
  const requestsByIp = new Map();

  setInterval(() => requestsByIp.clear(), 60 * 60 * 1000).unref();

  const server = http.createServer(async (request, response) => {
    try {
      const requestPath = new URL(request.url, "http://localhost").pathname;
      if (request.method === "GET" && publicFiles.has(requestPath)) {
        const [filePath, contentType] = publicFiles.get(requestPath);
        return send(response, 200, await fs.readFile(filePath), contentType);
      }

      if (request.method !== "POST" || requestPath !== "/pair") {
        return send(response, 404, { error: "Not found" });
      }

      const ip = String(
        request.headers["x-forwarded-for"] || request.socket.remoteAddress,
      )
        .split(",")
        .pop()
        .trim();
      const recentRequests = (requestsByIp.get(ip) || []).filter(
        (timestamp) => Date.now() - timestamp < 10 * 60 * 1000,
      );
      if (recentRequests.length >= 3) {
        return send(response, 429, {
          error: "Too many requests. Wait 10 minutes.",
        });
      }
      requestsByIp.set(ip, [...recentRequests, Date.now()]);

      let body = "";
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 500) {
          return send(response, 413, { error: "Too large" });
        }
      }

      const phone = String(JSON.parse(body).phone || "").replace(/\D/g, "");
      let version;
      try {
        ({ version } = await api.fetchLatestBaileysVersion());
      } catch {
        // Use the library's default version when version lookup is unavailable.
      }

      const { code, done } = await createPairing({
        B: api,
        logger,
        phone,
        version,
      });
      done.catch((error) =>
        logger.warn({ error: error.message }, "Pairing not completed"),
      );
      return send(response, 200, { code });
    } catch (error) {
      return send(response, 400, { error: error.message });
    }
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, process.env.HOST || "0.0.0.0", () => {
    console.log(`DECAN XMD pairing site on port ${port}`);
  });
}

main().catch((error) => {
  console.error("Could not start the pairing site:", error);
  process.exitCode = 1;
});
