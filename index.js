const express = require("express");
const pino = require("pino");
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
let connecting = false;
let connectionState = "starting";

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
      <input
        name="number"
        placeholder="Country code + phone number"
        required
      />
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
    return res.send("WhatsApp is still starting. Try again shortly.");
  }

  if (authState.state.creds.registered) {
    return res.send("WhatsApp is already connected.");
  }

  try {
    await new Promise(resolve => setTimeout(resolve, 3000));

    const code = await sock.requestPairingCode(number);

    res.send(`
      <h2>Your Pairing Code</h2>
      <h1>${code}</h1>
      <p>Enter this code in WhatsApp Linked Devices.</p>
    `);
  } catch (error) {
    console.error("Pairing error:", error);
    res.send("Pairing failed. Check Railway Logs and try again.");
  }
});

async function startWhatsApp() {
  if (connecting) return;
  connecting = true;

  try {
    const state = await useMultiFileAuthState(SESSION_DIR);
    authState = state;

    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      auth: state.state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      browser: ["BABAN X MD", "Chrome", "1.0.0"]
    });

    sock.ev.on("creds.update", state.saveCreds);

    sock.ev.on("connection.update", ({ connection, lastDisconnect }) => {
      connectionState = connection || connectionState;

      if (connection === "open") {
        console.log("WhatsApp connected successfully!");
      }

      if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;

        console.log("WhatsApp disconnected:", code);

        if (code === DisconnectReason.loggedOut) {
          console.log("Logged out. Pair again.");
          connectionState = "logged out";
          return;
        }

        connectionState = "reconnecting";

        setTimeout(() => {
          startWhatsApp();
        }, 5000);
      }
    });

    sock.ev.on("messages.upsert", async ({ messages }) => {
      for (const message of messages) {
        if (!message.message || message.key.fromMe) continue;

        const jid = message.key.remoteJid;
        if (!jid || jid.endsWith("@g.us")) continue;

        const text =
          message.message.conversation ||
          message.message.extendedTextMessage?.text ||
          "";

        if (text.trim().toLowerCase() === "hi" ||
            text.trim().toLowerCase() === "hello") {
          await sock.sendMessage(jid, {
            text: "Hello! BABAN X MD is online."
          });
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp startup error:", error);
    setTimeout(startWhatsApp, 5000);
  } finally {
    connecting = false;
  }
}

app.listen(PORT, () => {
  console.log(`BABAN X MD server running on ${PORT}`);
  startWhatsApp();
});
