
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
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3000;
const SESSION_DIR = "/app/session";

let sock;
let qrCode = "";
let connected = false;
let starting = false;
let pairingInProgress = false;
let socketReady = false;

async function startWhatsApp() {
  if (starting) return;
  starting = true;
  socketReady = false;

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState(SESSION_DIR);

    sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      browser: ["BABAN X MD", "Chrome", "1.0.0"],
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 15000,
      markOnlineOnConnect: false
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, qr, lastDisconnect } = update;

      if (qr) {
        qrCode = await QRCode.toDataURL(qr);
        console.log("New QR generated");
      }

      if (connection === "connecting") {
        console.log("Connecting to WhatsApp...");
      }

      if (connection === "open") {
        connected = true;
        socketReady = true;
        starting = false;
        qrCode = "";
        console.log("WhatsApp connected successfully");
      }

      if (connection === "close") {
        connected = false;
        socketReady = false;
        starting = false;

        const code =
          lastDisconnect?.error?.output?.statusCode;

        console.log("WhatsApp disconnected. Code:", code);

        if (code !== DisconnectReason.loggedOut) {
          setTimeout(startWhatsApp, 5000);
        } else {
          console.log("Logged out. Please pair again.");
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
    socketReady = false;
    setTimeout(startWhatsApp, 10000);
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
    socketReady,
    qrAvailable: !!qrCode,
    pairingInProgress
  });
});

app.get("/qr", (req, res) => {
  if (connected) {
    return res.send("WhatsApp already connected");
  }

  if (!qrCode) {
    return res.send("QR not ready. Please wait and refresh.");
  }

  res.send(`
    <h2>BABAN X MD QR Scan</h2>
    <img src="${qrCode}" width="300"/>
  `);
});

app.get("/pair", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>BABAN X MD Pair</title>
    </head>
    <body style="font-family:Arial;text-align:center;padding:25px">
      <h2>BABAN X MD</h2>
      <p>Enter your WhatsApp number with country code.</p>

      <form id="pairForm">
        <input
          id="number"
          type="tel"
          placeholder="Country code + number"
          required
          style="padding:12px;width:90%;max-width:300px"
        />
        <br><br>
        <button type="submit" style="padding:12px 25px">
          Get Pairing Code
        </button>
      </form>

      <h3 id="result"></h3>

      <script>
        document.getElementById("pairForm")
          .addEventListener("submit", async function(e) {
            e.preventDefault();

            const number =
              document.getElementById("number").value;

            const result =
              document.getElementById("result");

            result.textContent = "Generating code...";

            try {
              const response = await fetch("/pair", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json"
                },
                body: JSON.stringify({ number })
              });

              const data = await response.json();

              result.textContent = response.ok
                ? "Your pairing code: " + data.pairingCode
                : data.error || "Could not generate code";

            } catch (error) {
              result.textContent = "Connection error";
            }
          });
      </script>
    </body>
    </html>
  `);
});

app.post("/pair", async (req, res) => {
  const number = String(req.body.number || "")
    .replace(/\D/g, "");

  if (!number) {
    return res.status(400).json({
      error: "Phone number required with country code"
    });
  }

  if (!sock || connected || !socketReady || pairingInProgress) {
    return res.status(503).json({
      error: "WhatsApp connection is not ready. Wait and try again."
    });
  }

  try {
    pairingInProgress = true;

    const pairingCode =
      await sock.requestPairingCode(number);

    res.json({ pairingCode });

  } catch (error) {
    console.error("Pairing error:", error);

    res.status(500).json({
      error: "Pairing failed. Please check Railway logs."
    });

  } finally {
    pairingInProgress = false;
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("BABAN X MD server running on " + PORT);
  startWhatsApp();
});
