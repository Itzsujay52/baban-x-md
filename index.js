
const express = require("express");
const pino = require("pino");
const fs = require("fs");
const path = require("path");

const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason
} = require("@whiskeysockets/baileys");

const app = express();
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3000;
const SESSION_DIR = "/app/session";

let sock = null;
let authState = null;
let connectionState = "starting";
let starting = false;
let pairingInProgress = false;

app.get("/", (req, res) => {
  res.send(`
    <h2>BABAN X MD</h2>
    <p>WhatsApp Bot Server is running.</p>
    <a href="/pair">Connect WhatsApp</a>
  `);
});

app.get("/health", (req, res) => {
  res.send("BABAN X MD is running!");
});

app.get("/status", (req, res) => {
  res.json({ status: connectionState });
});

app.get("/pair", (req, res) => {
  res.send(`
    <h2>BABAN X MD Pairing</h2>
    <form method="POST" action="/pair">
      <input name="number"
        placeholder="Country code + phone number"
        required />
      <button type="submit">Get Pairing Code</button>
    </form>
  `);
});

function waitForConnection(socket, timeout = 30000) {
  return new Promise((resolve, reject) => {
    if (socket !== sock) {
      return reject(new Error("Socket changed"));
    }

    if (connectionState === "connecting") {
      return resolve();
    }

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Connection timeout"));
    }, timeout);

    function cleanup() {
      clearTimeout(timer);
      socket.ev.off("connection.update", handler);
    }

    function handler(update) {
      if (socket !== sock) {
        cleanup();
        return reject(new Error("Socket changed"));
      }

      if (update.connection === "connecting") {
        cleanup();
        resolve();
      }

      if (update.connection === "close") {
        cleanup();
        reject(new Error("WhatsApp disconnected"));
      }
    }

    socket.ev.on("connection.update", handler);
  });
}

app.post("/pair", async (req, res) => {
  const number = String(req.body.number || "").replace(/\D/g, "");

  if (!/^\d{8,15}$/.test(number)) {
    return res.send("Enter a valid number with country code.");
  }

  if (pairingInProgress) {
    return res.send("Pairing already in progress. Try later.");
  }

  if (!sock || !authState) {
    return res.send("WhatsApp is starting. Try again shortly.");
  }

  if (authState.state.creds.registered) {
    return res.send("WhatsApp is already connected.");
  }

  pairingInProgress = true;

  try {
    const currentSocket = sock;

    await waitForConnection(currentSocket);

    await new Promise(resolve => setTimeout(resolve, 3000));

    if (currentSocket !== sock) {
      throw new Error("Socket changed");
    }

    const code = await currentSocket.requestPairingCode(number);

    res.send(`
      <h2>BABAN X MD Pairing Code</h2>
      <h1>${code}</h1>
      <p>Enter this code in WhatsApp Linked Devices.</p>
    `);
  } catch (error) {
    console.error("Pairing error:", error.message);
    res.send("Pairing failed. Please check Railway Logs and try again.");
  } finally {
    pairingInProgress = false;
  }
});

async function startWhatsApp() {
  if (starting) return;
  starting = true;

  try {
    await fs.promises.mkdir(SESSION_DIR, { recursive: true });

    const state = await useMultiFileAuthState(SESSION_DIR);
    authState = state;

    const { version } = await fetchLatestBaileysVersion();

    const newSocket = makeWASocket({
      version,
      auth: state.state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000
    });

    sock = newSocket;
    connectionState = "starting";

    newSocket.ev.on("creds.update", state.saveCreds);

    newSocket.ev.on("connection.update", async ({ connection, lastDisconnect }) => {
      if (newSocket !== sock) return;

      if (connection) {
        connectionState = connection;
        console.log("WhatsApp connection:", connection);
      }

      if (connection === "open") {
        console.log("WhatsApp connected successfully!");
      }

      if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;

        console.log("WhatsApp disconnected:", code);

        connectionState = "disconnected";
        sock = null;
        pairingInProgress = false;

        if (code === DisconnectReason.loggedOut) {
          console.log("WhatsApp logged out. Session needs fresh pairing.");
          return;
        }

        setTimeout(() => {
          startWhatsApp();
        }, 5000);
      }
    });

    newSocket.ev.on("messages.upsert", async ({ messages }) => {
      for (const message of messages) {
        if (!message.message || message.key.fromMe) continue;

        const jid = message.key.remoteJid;
        if (!jid || jid.endsWith("@g.us")) continue;

        const messageText =
          message.message.conversation ||
          message.message.extendedTextMessage?.text ||
          "";

        const text = messageText.trim().toLowerCase();

        if (["hi", "hello"].includes(text)) {
          await newSocket.sendMessage(jid, {
            text: "Hello! BABAN X MD is online."
          });
        }

        if (["menu", ".menu", "!menu"].includes(text)) {
          await newSocket.sendMessage(jid, {
            text:
              "╭━━━〔 BABAN X MD 〕━━━╮\n" +
              "┃\n" +
              "┃ 1. .menu\n" +
              "┃ 2. .help\n" +
              "┃ 3. .owner\n" +
              "┃\n" +
              "╰━━━━━━━━━━━━━━━━╯\n" +
              "Bot is online!"
          });
        }

        if (text === ".help") {
          await newSocket.sendMessage(jid, {
            text: "BABAN X MD is online. Type .menu to see commands."
          });
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp startup error:", error);

    setTimeout(() => {
      startWhatsApp();
    }, 5000);
  } finally {
    starting = false;
  }
}

app.listen(PORT, () => {
  console.log(`BABAN X MD server running on ${PORT}`);
  startWhatsApp();
});
