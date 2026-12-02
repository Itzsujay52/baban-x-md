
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

let sock;
let authState;
let connectionState = "starting";
let starting = false;
let pairingInProgress = false;
let reconnectTimer;

async function clearSessionFiles() {
  await fs.promises.mkdir(SESSION_DIR, { recursive: true });

  const files = await fs.promises.readdir(SESSION_DIR);

  for (const file of files) {
    await fs.promises.rm(
      path.join(SESSION_DIR, file),
      { recursive: true, force: true }
    );
  }

  console.log("Old session files cleared.");
}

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

app.post("/pair", async (req, res) => {
  const number = String(req.body.number || "").replace(/\D/g, "");

  if (!/^\d{8,15}$/.test(number)) {
    return res.send("Enter a valid phone number with country code.");
  }

  if (!sock || !authState) {
    return res.send("WhatsApp is starting. Try again shortly.");
  }

  if (authState.state.creds.registered) {
    return res.send("WhatsApp is already registered.");
  }

  if (connectionState !== "connecting") {
    return res.send("WhatsApp connection is not ready. Try again shortly.");
  }

  if (pairingInProgress) {
    return res.send("Pairing is already in progress. Wait a moment.");
  }

  pairingInProgress = true;

  try {
    const currentSocket = sock;

    await new Promise(resolve => setTimeout(resolve, 3000));

    if (currentSocket !== sock || connectionState !== "connecting") {
      return res.send("Connection closed. Please try again shortly.");
    }

    const code = await currentSocket.requestPairingCode(number);

    res.send(`
      <h2>BABAN X MD Pairing Code</h2>
      <h1>${code}</h1>
      <p>Enter this code in WhatsApp Linked Devices.</p>
    `);
  } catch (error) {
    console.error("Pairing error:", error);
    res.send("Pairing failed. Check Railway Logs.");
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
      browser: ["BABAN X MD", "Chrome", "1.0.0"]
    });

    sock = newSocket;

    newSocket.ev.on("creds.update", state.saveCreds);

    newSocket.ev.on("connection.update", async ({ connection, lastDisconnect }) => {
      if (newSocket !== sock) return;

      if (connection) {
        connectionState = connection;
      }

      if (connection === "open") {
        console.log("WhatsApp connected successfully!");
      }

      if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;

        console.log("WhatsApp disconnected:", code);

        connectionState = "disconnected";
        pairingInProgress = false;
        sock = null;

        if (code === DisconnectReason.loggedOut) {
          console.log("Logged out. Clearing old session files.");

          try {
            await clearSessionFiles();
            reconnectTimer = setTimeout(startWhatsApp, 2000);
          } catch (error) {
            console.error("Session reset error:", error);
          }

          return;
        }

        reconnectTimer = setTimeout(startWhatsApp, 5000);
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

        if (text === "hi" || text === "hello") {
          await newSocket.sendMessage(jid, {
            text: "Hello! BABAN X MD is online."
          });
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp startup error:", error);
    reconnectTimer = setTimeout(startWhatsApp, 5000);
  } finally {
    starting = false;
  }
}

app.listen(PORT, () => {
  console.log(`BABAN X MD server running on ${PORT}`);
  startWhatsApp();
});
