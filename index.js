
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
const SETTINGS_FILE = path.join(SESSION_DIR, "baban-settings.json");

const OWNER_NUMBER = String(process.env.OWNER_NUMBER || "").replace(/\D/g, "");

let sock = null;
let connectionState = "starting";
let starting = false;
let settings = {
  prefix: ".",
  mode: "public"
};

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
      ".menu", ".help", ".alive", ".ping",
      ".runtime", ".status", ".prefix", ".mode",
      ".version", ".info", ".repo", ".uptime",
      ".speed", ".system", ".jid", ".time"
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
      ".owner", ".creator", ".contact", ".support",
      ".report", ".about", ".botinfo", ".credits"
    ]
  }
];

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"));
      settings = { ...settings, ...saved };
    }
  } catch (error) {
    console.error("Settings load error:", error.message);
  }
}

function saveSettings() {
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

function getRuntime() {
  const seconds = Math.floor(process.uptime());
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hours}h ${minutes}m ${secs}s`;
}

function getMenu() {
  let menu = `
             𝑩𝑨𝑩𝑨𝑵 𝑿 𝑴𝑫
━━━━━━━━━━━━━━━━━━━━━━━━

╭━━〔 𝑩𝑶𝑻 𝑰𝑵𝑭𝑶 〕
┃ 𝑶𝒘𝒏𝒆𝒓   : 𝑩𝑨𝑩𝑨𝑵
┃ 𝑪𝒓𝒆𝒂𝒕𝒐𝒓 : 𝑩𝑨𝑩𝑨𝑵
┃ 𝑷𝒓𝒆𝒇𝒊𝒙  : ${settings.prefix}
┃ 𝑴𝒐𝒅𝒆    : ${settings.mode.toUpperCase()}
┃ 𝑺𝒕𝒂𝒕𝒖𝒔  : ${connectionState.toUpperCase()}
╰━━━━━━━━━━━━━━━━━━━━━━━━

`;

  for (const section of menuSections) {
    menu += `\n╭━━〔 ${section.title} 〕\n`;

    for (const command of section.commands) {
      menu += `┃  ◦ ${command}\n`;
    }

    menu += "╰━━━━━━━━━━━━━━━━━━━━━━━━\n";
  }

  menu += `
━━━━━━━━━━━━━━━━━━━━━━━━
       𝑷𝑶𝑾𝑬𝑹𝑬𝑫 𝑩𝒀 𝑩𝑨𝑩𝑨𝑵 𝑿 𝑴𝑫
`;

  return menu;
}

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

async function handleMessage(message) {
  if (!message.message || message.key.fromMe) return;

  const jid = message.key.remoteJid;
  if (!jid || jid === "status@broadcast") return;

  const body =
    message.message.conversation ||
    message.message.extendedTextMessage?.text ||
    message.message.imageMessage?.caption ||
    message.message.videoMessage?.caption ||
    "";

  const raw = body.trim();
  if (!raw) return;

  const prefix = settings.prefix;
  if (!raw.startsWith(prefix)) return;

  const parts = raw.slice(prefix.length).trim().split(/\s+/);
  const command = (parts.shift() || "").toLowerCase();
  const args = parts;
  const sender = jid.split("@")[0];
  const isOwner = OWNER_NUMBER && sender === OWNER_NUMBER;

  if (settings.mode === "private" && !isOwner) return;

  if (command === "menu" || command === "help") {
    await sendLongMessage(jid, getMenu());
    return;
  }

  if (command === "ping") {
    await sock.sendMessage(jid, { text: "Pong! 🏓 BABAN X MD is active." });
    return;
  }

  if (command === "alive") {
    await sock.sendMessage(jid, {
      text: "𝑩𝑨𝑩𝑨𝑵 𝑿 𝑴𝑫\nStatus: ONLINE\nMode: " +
        settings.mode.toUpperCase()
    });
    return;
  }

  if (command === "runtime" || command === "uptime") {
    await sock.sendMessage(jid, { text: "Runtime: " + getRuntime() });
    return;
  }

  if (command === "owner" || command === "creator") {
    await sock.sendMessage(jid, { text: "𝑩𝑨𝑩𝑨𝑵" });
    return;
  }

  if (command === "prefix" || command === "setprefix") {
    if (!isOwner) {
      await sock.sendMessage(jid, { text: "Only the bot owner can change the prefix." });
      return;
    }

    const newPrefix = args[0];
    if (!newPrefix || newPrefix.length > 3) {
      await sock.sendMessage(jid, { text: `Current prefix: ${settings.prefix}\nUse: ${settings.prefix}prefix !` });
      return;
    }

    settings.prefix = newPrefix;
    saveSettings();

    await sock.sendMessage(jid, { text: "Prefix changed to: " + newPrefix });
    return;
  }

  if (command === "mode") {
    if (!isOwner) {
      await sock.sendMessage(jid, { text: "Only the bot owner can change mode." });
      return;
    }

    const mode = (args[0] || "").toLowerCase();
    if (!["public", "private"].includes(mode)) {
      await sock.sendMessage(jid, { text: "Use: " + prefix + "mode public OR private" });
      return;
    }

    settings.mode = mode;
    saveSettings();

    await sock.sendMessage(jid, { text: "Mode changed to " + mode.toUpperCase() });
    return;
  }

  if (command === "status" || command === "botinfo") {
    await sock.sendMessage(jid, {
      text: `BABAN X MD\nConnection: ${connectionState}\nMode: ${settings.mode}\nPrefix: ${settings.prefix}`
    });
    return;
  }

  if (command === "jid") {
    await sock.sendMessage(jid, { text: "Chat JID: " + jid });
    return;
  }

  const listed = menuSections.some(section => section.commands.includes(prefix + command));

  if (listed) {
    await sock.sendMessage(jid, {
      text: `The command "${command}" is listed in the menu, but its feature is not configured yet.`
    });
  }
}

async function startWhatsApp() {
  if (starting) return;
  starting = true;

  try {
    await fs.promises.mkdir(SESSION_DIR, { recursive: true });
    loadSettings();

    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    const { version } = await fetchLatestBaileysVersion();

    const newSocket = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000
    });

    sock = newSocket;
    connectionState = "connecting";

    newSocket.ev.on("creds.update", saveCreds);

    newSocket.ev.on("connection.update", ({ connection, lastDisconnect }) => {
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
        connectionState = "disconnected";
        sock = null;

        if (code === DisconnectReason.loggedOut) {
          console.log("WhatsApp logged out. Fresh pairing is required.");
          return;
        }

        setTimeout(startWhatsApp, 5000);
      }
    });

    newSocket.ev.on("messages.upsert", async ({ messages, type }) => {
      if (type !== "notify") return;

      for (const message of messages) {
        try {
          await handleMessage(message);
        } catch (error) {
          console.error("Message error:", error.message);
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp startup error:", error.message);
    setTimeout(startWhatsApp, 5000);
  } finally {
    starting = false;
  }
}

app.get("/", (req, res) => {
  res.send("<h2>BABAN X MD</h2><p>WhatsApp Bot Server is running.</p>");
});

app.get("/health", (req, res) => {
  res.send("BABAN X MD is running!");
});

app.get("/status", (req, res) => {
  res.json({
    status: connectionState,
    mode: settings.mode,
    prefix: settings.prefix
  });
});

app.listen(PORT, () => {
  console.log("BABAN X MD server running on port " + PORT);
  startWhatsApp();
});
