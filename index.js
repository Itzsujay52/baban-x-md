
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
// BABAN X MD - CONFIGURATION
// =====================================

const app = express();
app.use(express.urlencoded({ extended: true }));

const PORT = process.env.PORT || 3000;
const SESSION_DIR = "/app/session";
const SETTINGS_FILE = path.join(SESSION_DIR, "baban-settings.json");

const ENV_OWNER_NUMBER = String(process.env.OWNER_NUMBER || "")
  .replace(/\D/g, "");

let OWNER_NUMBER = "";
let sock = null;
let connectionState = "starting";
let starting = false;

let settings = {
  prefix: ".",
  mode: "public"
};

const BOT_NAME = "BABAN X MD";
const BOT_VERSION = "1.0.0";
const CREATOR_NAME = "BABAN";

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
// HELPER FUNCTIONS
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
// PROFESSIONAL MENU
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
┃  ◈ Ping     : Online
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
// MESSAGE FUNCTIONS
// =====================================

async function sendLongMessage(jid, text) {
  const limit = 3000;
  const lines = text.split("\n");
  let chunk = "";

  for (const line of lines) {
    if ((chunk + line + "\n").length > limit && chunk) {
      await sock.sendMessage(jid, { text: chunk });
      chunk = "";
      await new Promise(resolve => setTimeout(resolve, 400));
    }

    chunk += line + "\n";
  }

  if (chunk.trim()) {
    await sock.sendMessage(jid, { text: chunk });
  }
}

async function reply(jid, text) {
  if (!sock) return;
  await sock.sendMessage(jid, { text });
}

// =====================================
// MESSAGE HANDLER
// =====================================

async function handleMessage(message) {
  if (!message.message || !sock) return;

  const jid = message.key.remoteJid;

  if (!jid || jid === "status@broadcast") return;

  const msg =
    message.message.ephemeralMessage?.message ||
    message.message.viewOnceMessage?.message ||
    message.message;

  const body =
    msg.conversation ||
    msg.extendedTextMessage?.text ||
    msg.imageMessage?.caption ||
    msg.videoMessage?.caption ||
    "";

  const raw = body.trim();

  if (!raw || !raw.startsWith(settings.prefix)) return;

  const parts = raw.slice(settings.prefix.length)
    .trim()
    .split(/\s+/);

  const command = (parts.shift() || "").toLowerCase();
  const args = parts;

  if (!command) return;

  // Messages sent by the connected WhatsApp account
  // are treated as owner commands.
  const isFromMe = Boolean(message.key.fromMe);

  const senderJid = isFromMe
    ? (sock.user?.id || "")
    : (message.key.participant || jid);

  const senderNumber = isFromMe
    ? OWNER_NUMBER
    : getDigits(senderJid);

  const isOwner = Boolean(
    OWNER_NUMBER &&
    senderNumber &&
    senderNumber === OWNER_NUMBER
  );

  if (settings.mode === "private" && !isOwner) return;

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

  // OWNER / CREATOR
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

  // PREFIX VIEW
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

  // STATUS / BOT INFO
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

  // DATE / TIME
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

  // UNCONFIGURED COMMANDS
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

    if (OWNER_NUMBER) {
      console.log("Master Owner detected from saved session.");
    } else {
      console.log("Owner identity is not available yet.");
    }

    const { version } = await fetchLatestBaileysVersion();

    const newSocket = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      markOnlineOnConnect: false,
      syncFullHistory: false
    });

    sock = newSocket;
    connectionState = "connecting";

    newSocket.ev.on("creds.update", async () => {
      await saveCreds();

      OWNER_NUMBER =
        getDigits(newSocket.user?.id) ||
        OWNER_NUMBER ||
        ENV_OWNER_NUMBER;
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
          console.log(
            "Master Owner identity loaded:",
            Boolean(OWNER_NUMBER)
          );
        }

        if (connection === "close") {
          const code =
            lastDisconnect?.error?.output?.statusCode;

          connectionState = "disconnected";
          sock = null;

          if (code === DisconnectReason.loggedOut) {
            console.log(
              "WhatsApp logged out. Pairing is required."
            );
            return;
          }

          console.log("Reconnecting WhatsApp...");

          setTimeout(() => {
            startWhatsApp();
          }, 5000);
        }
      }
    );

    newSocket.ev.on(
      "messages.upsert",
      async ({ messages, type }) => {
        console.log("MESSAGE EVENT:", type, messages.length);
        
        if (type !== "notify") return;

        for (const message of messages) {
          try {
            await handleMessage(message);
          } catch (error) {
            console.error(
              "Message error:",
              error.message
            );
          }
        }
      }
    );

  } catch (error) {
    console.error(
      "WhatsApp startup error:",
      error.message
    );

    sock = null;

    setTimeout(() => {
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
