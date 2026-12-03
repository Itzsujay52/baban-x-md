const express = require("express");
const pino = require("pino");
const fs = require("fs");
const path = require("path");
const os = require("os");

const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason
} = require("@whiskeysockets/baileys");

// =====================================
// BABAN X MD CONFIG
// =====================================

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const PORT = process.env.PORT || 3000;
const SESSION_DIR = "/app/session";
const SETTINGS_FILE = path.join(
  SESSION_DIR,
  "baban-settings.json"
);

const ENV_OWNER_NUMBER = String(
  process.env.OWNER_NUMBER || ""
).replace(/\D/g, "");

const BOT_NAME = "BABAN X MD";
const BOT_VERSION = "1.0.0";
const CREATOR_NAME = "BABAN";

let OWNER_NUMBER = "";
let sock = null;
let connectionState = "starting";
let starting = false;
let reconnectTimer = null;

let settings = {
  prefix: ".",
  mode: "public"
};

// =====================================
// MENU CATEGORIES
// =====================================

const menuSections = [
  {
    title: "𝑶𝑾𝑵𝑬𝑹 𝑪𝑶𝑴𝑴𝑨𝑵𝑫𝑺",
    commands: [
      ".owner", ".creator", ".setprefix", ".prefix",
      ".mode", ".status", ".runtime", ".ping",
      ".alive", ".botinfo", ".version", ".support"
    ]
  },
  {
    title: "𝑺𝒀𝑺𝑻𝑬𝑴 & 𝑺𝑬𝑻𝑻𝑰𝑵𝑮𝑺",
    commands: [
      ".menu", ".help", ".info", ".repo",
      ".uptime", ".speed", ".system", ".jid",
      ".time", ".date"
    ]
  },
  {
    title: "𝑮𝑹𝑶𝑼𝑷 𝑴𝑨𝑵𝑨𝑮𝑬𝑴𝑬𝑵𝑻",
    commands: [
      ".groupinfo", ".grouplink", ".revoke", ".tagall",
      ".hidetag", ".promote", ".demote", ".kick",
      ".add", ".welcome", ".goodbye", ".antilink",
      ".mute", ".unmute", ".open", ".close"
    ]
  },
  {
    title: "𝑫𝑶𝑾𝑵𝑳𝑶𝑨𝑫 𝑪𝑬𝑵𝑻𝑬𝑹",
    commands: [
      ".play", ".song", ".video", ".ytv", ".yta",
      ".mp3", ".mp4", ".instagram", ".facebook",
      ".tiktok", ".twitter", ".spotify", ".mediafire",
      ".pinterest", ".gdrive", ".lyrics", ".soundcloud"
    ]
  },
  {
    title: "𝑨𝑹𝑻𝑰𝑭𝑰𝑪𝑰𝑨𝑳 𝑰𝑵𝑻𝑬𝑳𝑳𝑰𝑮𝑬𝑵𝑪𝑬",
    commands: [
      ".ai", ".gpt", ".ask", ".gemini", ".translate",
      ".imagine", ".describe", ".summarize", ".rewrite",
      ".grammar", ".explain", ".story", ".caption",
      ".question", ".coder", ".chat"
    ]
  },
  {
    title: "𝑴𝑬𝑫𝑰𝑨 𝑪𝑬𝑵𝑻𝑬𝑹",
    commands: [
      ".sticker", ".take", ".toimg", ".tomp4", ".tomp3",
      ".togif", ".blur", ".crop", ".resize", ".compress",
      ".enhance", ".circle", ".gray", ".invert",
      ".wanted", ".wasted"
    ]
  },
  {
    title: "𝑻𝑬𝑿𝑻 & 𝑭𝑶𝑵𝑻",
    commands: [
      ".font", ".fancy", ".style", ".bold", ".italic",
      ".reverse", ".mirror", ".small", ".big", ".tiny",
      ".bubble", ".symbol", ".unicode", ".attp",
      ".ttp", ".quote"
    ]
  },
  {
    title: "𝑻𝑶𝑶𝑳𝑺 & 𝑼𝑻𝑰𝑳𝑰𝑻𝑰𝑬𝑺",
    commands: [
      ".qr", ".readqr", ".calc", ".pdf", ".topdf",
      ".totext", ".tts", ".shorturl", ".weather",
      ".currency", ".date", ".timer", ".count",
      ".encode", ".decode", ".base64"
    ]
  },
  {
    title: "𝑭𝑼𝑵 & 𝑬𝑵𝑻𝑬𝑹𝑻𝑨𝑰𝑵𝑴𝑬𝑵𝑻",
    commands: [
      ".joke", ".meme", ".quiz", ".riddle", ".trivia",
      ".fact", ".compliment", ".truth", ".dare",
      ".roll", ".flip", ".guess", ".rps", ".8ball",
      ".choose", ".dice"
    ]
  },
  {
    title: "𝑺𝑬𝑨𝑹𝑪𝑯 & 𝑰𝑵𝑭𝑶",
    commands: [
      ".google", ".wiki", ".search", ".youtube",
      ".movie", ".anime", ".manga", ".news",
      ".lyrics", ".define", ".dictionary", ".github",
      ".npm", ".country", ".meaning", ".map"
    ]
  },
  {
    title: "𝑺𝑬𝑪𝑼𝑹𝑰𝑻𝒀 & 𝑷𝑹𝑶𝑻𝑬𝑪𝑻𝑰𝑶𝑵",
    commands: [
      ".antilink", ".antispam", ".antiflood",
      ".antitag", ".warn", ".unwarn", ".warnings",
      ".filter", ".security", ".safemode"
    ]
  },
  {
    title: "𝑪𝑶𝑵𝑻𝑨𝑪𝑻 & 𝑩𝑶𝑻 𝑰𝑵𝑭𝑶",
    commands: [
      ".contact", ".support", ".report",
      ".about", ".credits"
    ]
  }
];

// =====================================
// HELPERS
// =====================================

function getDigits(value) {
  return String(value || "")
    .split("@")[0]
    .split(":")[0]
    .replace(/\D/g, "");
}

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const saved = JSON.parse(
        fs.readFileSync(SETTINGS_FILE, "utf8")
      );

      settings = { ...settings, ...saved };
    }

    if (!["public", "private"].includes(settings.mode)) {
      settings.mode = "public";
    }

    if (
      typeof settings.prefix !== "string" ||
      !settings.prefix ||
      settings.prefix.length > 3 ||
      /\s/.test(settings.prefix)
    ) {
      settings.prefix = ".";
    }
  } catch (error) {
    console.error("Settings load error:", error.message);
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(
      SETTINGS_FILE,
      JSON.stringify(settings, null, 2)
    );
  } catch (error) {
    console.error("Settings save error:", error.message);
  }
}

function getRuntime() {
  const seconds = Math.floor(process.uptime());
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return `${days}d ${hours}h ${minutes}m ${secs}s`;
}

function getSystemInfo() {
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  const cpus = os.cpus();

  return {
    ram: `${(used / 1024 / 1024 / 1024).toFixed(2)} GB / ${(total / 1024 / 1024 / 1024).toFixed(2)} GB`,
    platform: os.platform(),
    architecture: os.arch(),
    cpu: cpus[0]?.model || "Unknown",
    cores: cpus.length
  };
}

// =====================================
// MENU
// =====================================

function getMenu() {
  const system = getSystemInfo();

  let menu = `
╭━━━〔 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 〕━━━╮
┃
┃  ✦ 𝐁𝐎𝐓 𝐈𝐍𝐅𝐎𝐑𝐌𝐀𝐓𝐈𝐎𝐍
┃
┃  ◈ Owner    : ${CREATOR_NAME}
┃  ◈ Creator  : ${CREATOR_NAME}
┃  ◈ Version  : ${BOT_VERSION}
┃  ◈ Prefix   : ${settings.prefix}
┃  ◈ Mode     : ${settings.mode.toUpperCase()}
┃  ◈ Status   : ${connectionState.toUpperCase()}
┃  ◈ Uptime   : ${getRuntime()}
┃  ◈ RAM      : ${system.ram}
┃  ◈ CPU      : ${system.cores} Cores
┃
╰━━━━━━━━━━━━━━━━━━━━━━

`;

  for (const section of menuSections) {
    menu += `╭───〔 ${section.title} 〕\n`;

    for (const command of section.commands) {
      menu += `│  ❍ ${command}\n`;
    }

    menu += `╰━━━━━━━━━━━━━━━━━━━━━━\n\n`;
  }

  menu += `
╭━━━━━━━━━━━━━━━━━━━━━━
┃  𝐏𝐎𝐖𝐄𝐑𝐄𝐃 𝐁𝐘 𝐁𝐀𝐁𝐀𝐍
┃  𝐓𝐇𝐀𝐍𝐊𝐒 𝐅𝐎𝐑 𝐔𝐒𝐈𝐍𝐆
╰━━━━━━━━━━━━━━━━━━━━━━
`;

  return menu;
}

// =====================================
// SEND MESSAGE
// =====================================

async function reply(jid, text) {
  if (!sock || connectionState !== "open") {
    console.log("Reply skipped: WhatsApp is not open.");
    return;
  }

  try {
    await sock.sendMessage(jid, { text });
    console.log("Reply sent successfully.");
  } catch (error) {
    console.error("Reply send error:", error.message);
  }
}

async function sendLongMessage(jid, text) {
  const limit = 3000;
  const lines = text.split("\n");
  let chunk = "";

  for (const line of lines) {
    if ((chunk + line + "\n").length > limit && chunk) {
      await reply(jid, chunk);
      chunk = "";
      await new Promise(resolve => setTimeout(resolve, 400));
    }

    chunk += line + "\n";
  }

  if (chunk.trim()) {
    await reply(jid, chunk);
  }
}

// =====================================
// EXTRACT MESSAGE TEXT
// =====================================

function extractMessageText(message) {
  if (!message || !message.message) return "";

  let msg = message.message;

  for (let i = 0; i < 5; i++) {
    if (msg.ephemeralMessage) {
      msg = msg.ephemeralMessage.message;
    } else if (msg.viewOnceMessage) {
      msg = msg.viewOnceMessage.message;
    } else if (msg.viewOnceMessageV2) {
      msg = msg.viewOnceMessageV2.message;
    } else if (msg.documentWithCaptionMessage) {
      msg = msg.documentWithCaptionMessage.message;
    } else if (msg.editedMessage) {
      msg = msg.editedMessage.message;
    } else {
      break;
    }
  }

  return (
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.videoMessage?.caption ||
    msg.documentMessage?.caption ||
    msg.buttonsResponseMessage?.selectedButtonId ||
    msg.listResponseMessage?.singleSelectReply?.selectedRowId ||
    msg.templateButtonReplyMessage?.selectedId ||
    ""
  );
}

// =====================================
// MESSAGE HANDLER
// =====================================

async function handleMessage(message) {
  if (!message || !message.message || !sock) return;

  const jid = message.key?.remoteJid;

  if (!jid || jid === "status@broadcast") return;
  if (jid.endsWith("@newsletter")) return;

  const body = extractMessageText(message).trim();

  if (!body) return;

  console.log("Incoming text received.");

  if (!body.startsWith(settings.prefix)) return;

  const parts = body
    .slice(settings.prefix.length)
    .trim()
    .split(/\s+/);

  const command = (parts.shift() || "").toLowerCase();
  const args = parts;

  if (!command) return;

  const isFromMe = Boolean(message.key.fromMe);

  const senderJid = isFromMe
    ? (sock.user?.id || "")
    : (message.key.participant || jid);

  const senderNumber = isFromMe
    ? OWNER_NUMBER
    : getDigits(senderJid);

  const isOwner = Boolean(
    isFromMe ||
    (
      OWNER_NUMBER &&
      senderNumber &&
      senderNumber === OWNER_NUMBER
    )
  );

  console.log("Command received:", command);
  console.log("Owner command:", isOwner);

  if (settings.mode === "private" && !isOwner) {
    console.log("Private mode: non-owner command ignored.");
    return;
  }

  // MENU
  if (command === "menu" || command === "help") {
    await sendLongMessage(jid, getMenu());
    return;
  }

  // PING
  if (command === "ping") {
    await reply(jid, "🏓 Pong!\nBABAN X MD is active.");
    return;
  }

  // ALIVE
  if (command === "alive") {
    await reply(
      jid,
      `𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃\n\nStatus : ${connectionState.toUpperCase()}\nMode : ${settings.mode.toUpperCase()}\nRuntime : ${getRuntime()}`
    );
    return;
  }

  // OWNER
  if (command === "owner" || command === "creator") {
    await reply(
      jid,
      `𝐎𝐰𝐧𝐞𝐫 : ${CREATOR_NAME}\n𝐂𝐫𝐞𝐚𝐭𝐨𝐫 : ${CREATOR_NAME}`
    );
    return;
  }

  // RUNTIME
  if (command === "runtime" || command === "uptime") {
    await reply(jid, "⏱ Runtime: " + getRuntime());
    return;
  }

  // PREFIX
  if (command === "prefix") {
    await reply(
      jid,
      `Current prefix: ${settings.prefix}\nChange it with: ${settings.prefix}setprefix !`
    );
    return;
  }

  // SET PREFIX
  if (command === "setprefix") {
    if (!isOwner) {
      await reply(jid, "Only the Master Owner can change the prefix.");
      return;
    }

    const newPrefix = args[0];

    if (
      !newPrefix ||
      newPrefix.length > 3 ||
      /\s/.test(newPrefix)
    ) {
      await reply(
        jid,
        `Use: ${settings.prefix}setprefix !\nMaximum 3 characters.`
      );
      return;
    }

    settings.prefix = newPrefix;
    saveSettings();

    await reply(jid, "✅ Prefix changed to: " + newPrefix);
    return;
  }

  // MODE
  if (command === "mode") {
    if (!isOwner) {
      await reply(jid, "Only the Master Owner can change bot mode.");
      return;
    }

    const mode = (args[0] || "").toLowerCase();

    if (!["public", "private"].includes(mode)) {
      await reply(
        jid,
        `Use: ${settings.prefix}mode public\nor\n${settings.prefix}mode private`
      );
      return;
    }

    settings.mode = mode;
    saveSettings();

    await reply(jid, `✅ Mode changed to ${mode.toUpperCase()}`);
    return;
  }

  // STATUS
  if (
    command === "status" ||
    command === "botinfo" ||
    command === "info"
  ) {
    const system = getSystemInfo();

    await reply(
      jid,
      `𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃\n\nConnection : ${connectionState}\nMode : ${settings.mode}\nPrefix : ${settings.prefix}\nVersion : ${BOT_VERSION}\nRuntime : ${getRuntime()}\nRAM : ${system.ram}`
    );
    return;
  }

  // VERSION
  if (command === "version") {
    await reply(jid, `${BOT_NAME}\nVersion: ${BOT_VERSION}`);
    return;
  }

  // SYSTEM
  if (command === "system") {
    const system = getSystemInfo();

    await reply(
      jid,
      `𝐒𝐘𝐒𝐓𝐄𝐌 𝐈𝐍𝐅𝐎\n\nPlatform: ${system.platform}\nArchitecture: ${system.architecture}\nCPU: ${system.cpu}\nCores: ${system.cores}\nRAM: ${system.ram}`
    );
    return;
  }

  // SPEED
  if (command === "speed") {
    const start = Date.now();

    await reply(
      jid,
      `Response speed: ${Date.now() - start} ms`
    );
    return;
  }

  // TIME
  if (command === "time") {
    await reply(
      jid,
      "Current time: " +
      new Date().toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata"
      })
    );
    return;
  }

  // DATE
  if (command === "date") {
    await reply(
      jid,
      "Current date: " +
      new Date().toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata"
      })
    );
    return;
  }

  // JID
  if (command === "jid") {
    await reply(jid, "Chat JID: " + jid);
    return;
  }

  // SUPPORT
  if (command === "support" || command === "contact") {
    await reply(
      jid,
      "BABAN X MD Support\nSupport contact has not been configured yet."
    );
    return;
  }

  // REPO
  if (command === "repo") {
    await reply(
      jid,
      "BABAN X MD\nRepository: GitHub repo not configured in this bot."
    );
    return;
  }

  // OTHER LISTED COMMANDS
  const listed = menuSections.some(section =>
    section.commands.includes(settings.prefix + command)
  );

  if (listed) {
    await reply(
      jid,
      `⚙️ The "${command}" command is listed in the menu, but its feature is not configured yet.`
    );
  }
}

// =====================================
// WHATSAPP CONNECTION
// =====================================

async function startWhatsApp() {
  if (starting || sock) return;

  starting = true;

  try {
    await fs.promises.mkdir(SESSION_DIR, {
      recursive: true
    });

    loadSettings();

    const { state, saveCreds } =
      await useMultiFileAuthState(SESSION_DIR);

    OWNER_NUMBER =
      getDigits(state.creds.me?.id) ||
      ENV_OWNER_NUMBER;

    console.log("Saved WhatsApp session loaded.");
    console.log("Owner configured:", Boolean(OWNER_NUMBER));

    const { version } = await fetchLatestBaileysVersion();

    console.log("Baileys version loaded:", version.join("."));

    const newSocket = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "info" }),
      printQRInTerminal: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      markOnlineOnConnect: true,
      syncFullHistory: false
    });

    sock = newSocket;
    connectionState = "connecting";

    newSocket.ev.on("creds.update", async () => {
      try {
        await saveCreds();

        OWNER_NUMBER =
          getDigits(newSocket.user?.id) ||
          OWNER_NUMBER ||
          ENV_OWNER_NUMBER;
      } catch (error) {
        console.error("Credential save error:", error.message);
      }
    });

    newSocket.ev.on(
      "connection.update",
      ({ connection, lastDisconnect }) => {
        if (newSocket !== sock) return;

        if (connection) {
          connectionState = connection;
          console.log("WhatsApp connection:", connection);
        }

        if (connection === "open") {
          OWNER_NUMBER =
            getDigits(newSocket.user?.id) ||
            OWNER_NUMBER ||
            ENV_OWNER_NUMBER;

          console.log("BABAN X MD connected successfully!");
          console.log("Owner identity loaded:", Boolean(OWNER_NUMBER));
        }

        if (connection === "close") {
          const code =
            lastDisconnect?.error?.output?.statusCode;

          connectionState = "disconnected";
          sock = null;

          console.log("WhatsApp connection closed.");
          console.log("Disconnect code:", code);

          if (code === DisconnectReason.loggedOut) {
            console.log("WhatsApp logged out. Pairing is required.");
            return;
          }

          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
          }

          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            startWhatsApp();
          }, 5000);
        }
      }
    );

    // =====================================
    // MESSAGE EVENT LISTENER
    // =====================================

    newSocket.ev.on(
      "messages.upsert",
      async ({ messages, type }) => {
        console.log(
          "MESSAGE EVENT RECEIVED:",
          type,
          "Count:",
          messages?.length || 0
        );

        if (type !== "notify") return;

        for (const message of messages || []) {
          try {
            await handleMessage(message);
          } catch (error) {
            console.error("Message handler error:", error.message);
          }
        }
      }
    );

    console.log("Message listener registered.");

  } catch (error) {
    console.error("WhatsApp startup error:", error.message);

    sock = null;
    connectionState = "error";

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
    }

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      startWhatsApp();
    }, 5000);

  } finally {
    starting = false;
  }
}

// =====================================
// WEB SERVER
// =====================================

app.get("/", (req, res) => {
  res.send(`
    <html>
      <head>
        <title>BABAN X MD</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
      </head>
      <body style="background:#101010;color:white;text-align:center;font-family:Arial;padding:40px">
        <h1>BABAN X MD</h1>
        <p>WhatsApp Bot Server is running.</p>
        <p>Status: ${connectionState}</p>
      </body>
    </html>
  `);
});

app.get("/health", (req, res) => {
  res.send("BABAN X MD is running!");
});

app.get("/status", (req, res) => {
  res.json({
    bot: BOT_NAME,
    version: BOT_VERSION,
    status: connectionState,
    mode: settings.mode,
    prefix: settings.prefix,
    ownerConfigured: Boolean(OWNER_NUMBER),
    runtime: getRuntime()
  });
});

// =====================================
// START SERVER
// =====================================

app.listen(PORT, () => {
  console.log(`${BOT_NAME} server running on port ${PORT}`);
  startWhatsApp();
});
