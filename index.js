
const express = require("express");
const fs = require("fs/promises");
const path = require("path");

const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require("@whiskeysockets/baileys");

const QRCode = require("qrcode");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3000;
const SESSION_DIR = "/app/session";
const RESET_MARKER = path.join(SESSION_DIR, ".reset-done");

// Reset old session only once.
const RESET_SESSION_ONCE = true;

let sock = null;
let qrCode = "";
let connected = false;
let starting = false;
let socketReady = false;
let pairingInProgress = false;
let retryTimer = null;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function startWhatsApp() {
  if (starting || connected) return;

  starting = true;
  socketReady = false;

  try {
    await fs.mkdir(SESSION_DIR, { recursive: true });

    if (RESET_SESSION_ONCE) {
      try {
        await fs.access(RESET_MARKER);
      } catch {
        await fs.rm(SESSION_DIR, {
          recursive: true,
          force: true
        });

        await fs.mkdir(SESSION_DIR, {
          recursive: true
        });

        await fs.writeFile(RESET_MARKER, "done");

        console.log("Old session reset once.");
      }
    }

    const { state, saveCreds } =
      await useMultiFileAuthState(SESSION_DIR);

    let version;

    try {
      const result = await fetchLatestBaileysVersion();
      version = result.version;
      console.log("WhatsApp Web version:", version);
    } catch (error) {
      console.log("Using default WhatsApp version.");
    }

    const options = {
      auth: state,
      printQRInTerminal: false,
      browser: ["BABAN X MD", "Chrome", "1.0.0"],
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 15000,
      markOnlineOnConnect: false
    };

    if (version) {
      options.version = version;
    }

    sock = makeWASocket(options);

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async update => {
      const { connection, qr, lastDisconnect } = update;

      if (qr) {
        try {
          qrCode = await QRCode.toDataURL(qr);
          socketReady = true;
          console.log("WhatsApp pairing is ready.");
        } catch (error) {
          console.log("QR event error:", error.message);
        }
      }

      if (connection === "connecting") {
        console.log("Connecting to WhatsApp...");
      }

      if (connection === "open") {
        connected = true;
        socketReady = true;
        starting = false;
        qrCode = "";

        console.log("BABAN X MD connected successfully!");
      }

      if (connection === "close") {
        connected = false;
        socketReady = false;
        starting = false;
        sock = null;
        qrCode = "";

        const code =
          lastDisconnect?.error?.output?.statusCode;

        console.log("WhatsApp disconnected. Code:", code);

        if (code === DisconnectReason.loggedOut) {
          console.log("Logged out. Fresh pairing required.");
          return;
        }

        if (retryTimer) clearTimeout(retryTimer);

        retryTimer = setTimeout(() => {
          startWhatsApp();
        }, 15000);
      }
    });

    sock.ev.on("messages.upsert", async ({ messages }) => {
      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const jid = msg.key.remoteJid;

        if (!jid || jid === "status@broadcast") continue;

        const messageText =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          "";

        const command = messageText.trim().toLowerCase();

        try {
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
        } catch (error) {
          console.log("Message error:", error.message);
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp startup error:", error);

    starting = false;
    socketReady = false;

    if (retryTimer) clearTimeout(retryTimer);

    retryTimer = setTimeout(startWhatsApp, 15000);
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

app.get("/pair", (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport"
        content="width=device-width, initial-scale=1">
      <title>BABAN X MD Pairing</title>
    </head>
    <body style="font-family:Arial;text-align:center;padding:25px">
      <h2>BABAN X MD</h2>
      <p>Enter WhatsApp number with country code.</p>

      <form id="pairForm">
        <input
          id="number"
          type="tel"
          placeholder="Example: 919876543210"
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
                : data.error || "Pairing failed.";

            } catch (error) {
              result.textContent = "Connection error.";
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

  if (!/^\d{8,15}$/.test(number)) {
    return res.status(400).json({
      error: "Enter a valid number with country code."
    });
  }

  if (connected) {
    return res.status(400).json({
      error: "WhatsApp is already connected."
    });
  }

  if (pairingInProgress) {
    return res.status(409).json({
      error: "Pairing already in progress."
    });
  }

  if (!sock || !socketReady) {
    return res.status(503).json({
      error: "WhatsApp is starting. Wait for pairing readiness."
    });
  }

  try {
    pairingInProgress = true;

    await sleep(1000);

    const pairingCode =
      await sock.requestPairingCode(number);

    console.log("Pairing code generated successfully.");

    return res.json({ pairingCode });

  } catch (error) {
    console.error("Pairing error:", error);

    return res.status(500).json({
      error: "Pairing failed. Check Railway logs."
    });

  } finally {
    pairingInProgress = false;
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("BABAN X MD server running on " + PORT);
  startWhatsApp();
});
