
const express = require("express");
const pino = require("pino");
const fs = require("fs");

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
const OWNER_NUMBER = String(process.env.OWNER_NUMBER || "").replace(/\D/g, "");

let sock = null;
let authState = null;
let connectionState = "starting";
let starting = false;
let pairingInProgress = false;
let botMode = "public";

const startedAt = Date.now();

function getRuntime() {
  const seconds = Math.floor((Date.now() - startedAt) / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return `${days}d ${hours}h ${minutes}m ${secs}s`;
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
  res.json({ status: connectionState, mode: botMode });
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

function getMenu() {
  return `
╭───〔 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 〕───
│ 𝐎𝐰𝐧𝐞𝐫 : ${OWNER_NUMBER ? "Configured" : "Not set"}
│ 𝐏𝐫𝐞𝐟𝐢𝐱 : .
│ 𝐌𝐨𝐝𝐞 : ${botMode.toUpperCase()}
╰────────────────────

╭──〔 𝐁𝐎𝐓 & 𝐒𝐘𝐒𝐓𝐄𝐌 〕
│ .alive
│ .menu
│ .help
│ .ping
│ .runtime
│ .owner
│ .jid
│ .mode public
│ .mode private
╰────────────────────

BABAN X MD is running!
`;
}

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
        try {
          if (!message.message || message.key.fromMe) continue;

          const jid = message.key.remoteJid;
          if (!jid || jid.endsWith("@g.us")) continue;

          const messageText =
            message.message.conversation ||
            message.message.extendedTextMessage?.text ||
            message.message.imageMessage?.caption ||
            message.message.videoMessage?.caption ||
            "";

          const rawText = messageText.trim();
          const text = rawText.toLowerCase();
          const senderNumber = jid.split("@")[0];
          const isOwner =
            OWNER_NUMBER && senderNumber === OWNER_NUMBER;

          if (botMode === "private" && !isOwner) continue;

          if (["hi", "hello"].includes(text)) {
            await newSocket.sendMessage(jid, {
              text: "Hello! BABAN X MD is online. Type .menu"
            });
            continue;
          }

          if (["menu", ".menu", "!menu"].includes(text)) {
            await newSocket.sendMessage(jid, {
              text: getMenu()
            });
            continue;
          }

          if (text === ".help") {
            await newSocket.sendMessage(jid, {
              text: "Type .menu to see the available BABAN X MD commands."
            });
            continue;
          }

          if (text === ".alive") {
            await newSocket.sendMessage(jid, {
              text: "╭━━〔 BABAN X MD 〕━━╮\n┃ Status: ONLINE\n┃ Mode: " +
                botMode.toUpperCase() +
                "\n╰━━━━━━━━━━━━━━━━╯"
            });
            continue;
          }

          if (text === ".ping") {
            await newSocket.sendMessage(jid, {
              text: "Pong! 🏓\nBABAN X MD is active."
            });
            continue;
          }

          if (text === ".runtime") {
            await newSocket.sendMessage(jid, {
              text: "⏱️ Bot Runtime: " + getRuntime()
            });
            continue;
          }

          if (text === ".owner") {
            await newSocket.sendMessage(jid, {
              text: OWNER_NUMBER
                ? "Owner number is configured."
                : "Owner number is not configured yet."
            });
            continue;
          }

          if (text === ".jid") {
            await newSocket.sendMessage(jid, {
              text: "Chat JID: " + jid
            });
            continue;
          }

          if (text.startsWith(".mode")) {
            if (!isOwner) {
              await newSocket.sendMessage(jid, {
                text: "Only the bot owner can change the mode."
              });
              continue;
            }

            const requestedMode = text.split(/\s+/)[1];

            if (!["public", "private"].includes(requestedMode)) {
              await newSocket.sendMessage(jid, {
                text: "Use .mode public or .mode private"
              });
              continue;
            }

            botMode = requestedMode;

            await newSocket.sendMessage(jid, {
              text: "Bot mode changed to " + botMode.toUpperCase()
            });
            continue;
          }

        } catch (error) {
          console.error("Message handling error:", error.message);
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
