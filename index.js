
const express = require("express");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require("@whiskeysockets/baileys");
const QRCode = require("qrcode");
const fs = require("fs");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;

let sock;
let qrCode = "";
let pairingCode = "";
let connected = false;
let starting = false;

async function startWhatsApp() {
  if (starting) return;
  starting = true;

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState("/app/session");

    sock = makeWASocket({
      auth: state,
      printQRInTerminal: false
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, qr, lastDisconnect } = update;

      if (qr) {
        qrCode = await QRCode.toDataURL(qr);
        console.log("New QR generated");
      }

      if (connection === "open") {
        connected = true;
        qrCode = "";
        pairingCode = "";
        console.log("WhatsApp connected");
      }

      if (connection === "close") {
        connected = false;
        starting = false;

        const code =
          lastDisconnect?.error?.output?.statusCode;

        if (code !== DisconnectReason.loggedOut) {
          setTimeout(startWhatsApp, 5000);
        }
      }
    });

    sock.ev.on("messages.upsert", async ({ messages }) => {
      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const jid = msg.key.remoteJid;

        if (!jid || jid === "status@broadcast") continue;

        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          "";

        const command = text.trim().toLowerCase();

        if (command === "hello" || command === "hi") {
          await sock.sendMessage(jid, {
            text: "Hello! BABAN X MD is online."
          });
        }

        if (command === "/status") {
          await sock.sendMessage(jid, {
            text: connected
              ? "BABAN X MD is connected."
              : "BABAN X MD is disconnected."
          });
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp error:", error);
    starting = false;
  }
}

app.get("/", (req, res) => {
  res.send("BABAN X MD is running!");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    whatsapp: connected
  });
});

app.get("/status", (req, res) => {
  res.json({
    connected,
    qrAvailable: !!qrCode,
    pairingCodeAvailable: !!pairingCode
  });
});

app.get("/qr", (req, res) => {
  if (connected) {
    return res.send("WhatsApp already connected");
  }

  if (!qrCode) {
    return res.send("QR not ready. Please wait.");
  }

  res.send(`
    <h2>BABAN X MD QR Scan</h2>
    <img src="${qrCode}" width="300"/>
  `);
});

app.post("/pair", async (req, res) => {
  const number = String(req.body.number || "").replace(/\D/g, "");

  if (!number) {
    return res.status(400).json({
      error: "Phone number required with country code"
    });
  }

  if (!sock || connected) {
    return res.status(400).json({
      error: "WhatsApp is not ready for pairing"
    });
  }

  try {
    pairingCode = await sock.requestPairingCode(number);
    res.json({ pairingCode });
  } catch (error) {
    res.status(500).json({
      error: "Could not generate pairing code"
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("BABAN X MD server running on " + PORT);
  startWhatsApp();
});
