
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

// ================= CONFIG =================

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const SESSION_DIR = "/app/session";
const SETTINGS_FILE = path.join(SESSION_DIR, "baban-settings.json");

const BOT_NAME = "BABAN X MD";
const VERSION = "1.0.0";
const CREATOR = "BABAN";

let sock = null;
let starting = false;
let reconnectTimer = null;
let connectionState = "starting";
let OWNER_NUMBER = String(process.env.OWNER_NUMBER || "").replace(/\D/g, "");

let settings = {
  prefix: ".",
  mode: "public"
};

// ================= FONT =================

function stylish(text) {
  const normal = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const fancy = "𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯";

  return String(text).split("").map(c => {
    const i = normal.indexOf(c);
    return i < 0 ? c : fancy[i];
  }).join("");
}

// ================= MENU =================

const menuSections = [
  {
    title: "𝐎𝐖𝐍𝐄𝐑",
    commands: ["owner", "creator", "prefix", "setprefix", "mode", "status"]
  },
  {
    title: "𝐆𝐄𝐍𝐄𝐑𝐀𝐋",
    commands: ["menu", "help", "ping", "alive", "info", "botinfo", "version", "runtime", "uptime", "speed", "system", "jid", "time", "date"]
  },
  {
    title: "𝐆𝐑𝐎𝐔𝐏",
    commands: ["groupinfo", "grouplink", "tagall", "hidetag", "promote", "demote", "kick", "add", "welcome", "goodbye", "antilink", "mute", "unmute", "open", "close"]
  },
  {
    title: "𝐃𝐎𝐖𝐍𝐋𝐎𝐀𝐃𝐄𝐑",
    commands: ["play", "song", "video", "ytv", "yta", "mp3", "mp4", "instagram", "facebook", "tiktok", "twitter", "spotify", "mediafire"]
  },
  {
    title: "𝐀𝐈",
    commands: ["ai", "gpt", "ask", "gemini", "translate", "imagine", "describe", "summarize", "rewrite", "explain", "story", "caption", "coder", "chat"]
  },
  {
    title: "𝐌𝐄𝐃𝐈𝐀",
    commands: ["sticker", "take", "toimg", "tomp4", "tomp3", "togif", "blur", "crop", "resize", "compress", "enhance", "circle", "gray"]
  },
  {
    title: "𝐓𝐄𝐗𝐓 & 𝐅𝐎𝐍𝐓",
    commands: ["font", "fancy", "style", "bold", "italic", "reverse", "mirror", "small", "big", "tiny", "bubble", "symbol", "unicode", "quote"]
  },
  {
    title: "𝐓𝐎𝐎𝐋𝐒",
    commands: ["qr", "calc", "pdf", "topdf", "totext", "tts", "shorturl", "weather", "currency", "timer", "count", "encode", "decode", "base64"]
  },
  {
    title: "𝐅𝐔𝐍",
    commands: ["joke", "meme", "quiz", "riddle", "trivia", "fact", "compliment", "truth", "dare", "roll", "flip", "guess", "rps", "8ball", "dice"]
  },
  {
    title: "𝐒𝐄𝐀𝐑𝐂𝐇",
    commands: ["google", "wiki", "search", "youtube", "movie", "anime", "manga", "news", "lyrics", "define", "github", "npm"]
  }
];

function getRuntime() {
  const s = Math.floor(process.uptime());
  return `${Math.floor(s / 86400)}d ${Math.floor(s % 86400 / 3600)}h ${Math.floor(s % 3600 / 60)}m ${s % 60}s`;
}

function getMenu() {
  let text = `
𝆺𝅥𝆬⎯꯭᪳ꜛ𓆩𝐁֟͜𝐀𝐁𝐀𝐍 𝐗 𝐌͢𝐃𓆪ː͢˺ ⃪꯭꯭𝆺𝅥𝆬

╭══════════════⊷
┃ ❍ 𝐁𝐨𝐭 : ${BOT_NAME}
┃ ❍ 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 : ${CREATOR}
┃ ❍ 𝐔𝐩𝐭𝐢𝐦𝐞 : ${getRuntime()}
┃ ❍ 𝐕𝐞𝐫𝐬𝐢𝐨𝐧 : ${VERSION}
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 : ${settings.prefix}
┃ ❍ 𝐌𝐨𝐝𝐞 : ${settings.mode}
┃ ❍ 𝐒𝐭𝐚𝐭𝐮𝐬 : ${connectionState}
╰══════════════⊷

`;

  for (const section of menuSections) {
    text += `*〄⟩ ${section.title} |-𓋜*\n`;
    text += "╭══════════════⊷\n";

    for (const cmd of section.commands) {
      text += `┃ ❍ ${settings.prefix}${stylish(cmd)}\n`;
    }

    text += "╰════════════════⊷\n\n";
  }

  text += "> 𝖡𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃\n> Crafted by BABAN";
  return text;
}

// ================= SETTINGS =================

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      settings = {
        ...settings,
        ...JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"))
      };
    }
  } catch (e) {
    console.log("Settings error:", e.message);
  }

  if (!["public", "private"].includes(settings.mode)) {
    settings.mode = "public";
  }

  if (!settings.prefix || settings.prefix.length > 3 || /\s/.test(settings.prefix)) {
    settings.prefix = ".";
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch (e) {
    console.log("Settings save error:", e.message);
  }
}

function getDigits(value) {
  return String(value || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

// ================= MESSAGE TEXT =================

function extractMessageText(message) {
  if (!message?.message) return "";

  let msg = message.message;

  for (let i = 0; i < 10; i++) {
    if (msg.ephemeralMessage) {
      msg = msg.ephemeralMessage.message;
    } else if (msg.viewOnceMessage) {
      msg = msg.viewOnceMessage.message;
    } else if (msg.viewOnceMessageV2) {
      msg = msg.viewOnceMessageV2.message;
    } else if (msg.documentWithCaptionMessage) {
      msg = msg.documentWithCaptionMessage.message;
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

// ================= SEND =================

async function reply(jid, text) {
  if (!sock || connectionState !== "open") {
    console.log("SEND FAILED: socket not open", connectionState);
    return;
  }

  try {
    await sock.sendMessage(jid, { text });
    console.log("SEND SUCCESS:", jid);
  } catch (e) {
    console.error("SEND ERROR:", e.stack || e.message);
  }
}

async function sendLongMessage(jid, text) {
  const limit = 3500;
  const lines = text.split("\n");
  let chunk = "";

  for (const line of lines) {
    if ((chunk + line + "\n").length > limit && chunk) {
      await reply(jid, chunk);
      chunk = "";
      await new Promise(r => setTimeout(r, 500));
    }
    chunk += line + "\n";
  }

  if (chunk.trim()) await reply(jid, chunk);
}

// ================= COMMAND HANDLER =================

async function handleMessage(message) {
  if (!message?.message || !message.key || !sock) return;

  const jid = message.key.remoteJid;
  if (!jid || jid === "status@broadcast" || jid.endsWith("@newsletter")) return;

  const body = extractMessageText(message).trim();
  if (!body) {
    console.log("Message has no text/caption.");
    return;
  }

  console.log("TEXT RECEIVED:", body.slice(0, 100));

  if (!body.startsWith(settings.prefix)) {
    console.log("Prefix not matched.");
    return;
  }

  const parts = body.slice(settings.prefix.length).trim().split(/\s+/);
  const command = (parts.shift() || "").toLowerCase();
  const args = parts;

  if (!command) return;

  const isFromMe = Boolean(message.key.fromMe);
  const sender = message.key.participant || jid;
  const isOwner = isFromMe || (OWNER_NUMBER && getDigits(sender) === OWNER_NUMBER);

  console.log("COMMAND:", command, "OWNER:", Boolean(isOwner));

  if (settings.mode === "private" && !isOwner) {
    await reply(jid, "Bot is in private mode.");
    return;
  }

  if (command === "menu" || command === "help") {
    await sendLongMessage(jid, getMenu());
    return;
  }

  if (command === "ping" || command === "speed") {
    await reply(jid, `╭══════════════⊷\n┃ 🏓 𝐏𝐎𝐍𝐆!\n┃ ❍ 𝐁𝐨𝐭 : ${BOT_NAME}\n┃ ❍ 𝐒𝐭𝐚𝐭𝐮𝐬 : ${connectionState}\n╰════════════════⊷`);
    return;
  }

  if (command === "alive") {
    await reply(jid, `╭══════════════⊷\n┃ ❍ ${BOT_NAME}\n┃ ❍ Status : ${connectionState}\n┃ ❍ Mode : ${settings.mode}\n┃ ❍ Prefix : ${settings.prefix}\n┃ ❍ Runtime : ${getRuntime()}\n╰════════════════⊷\n\nBot is alive!`);
    return;
  }

  if (command === "owner" || command === "creator") {
    await reply(jid, `╭══════════════⊷\n┃ ❍ Creator : ${CREATOR}\n┃ ❍ Owner configured : ${Boolean(OWNER_NUMBER)}\n╰════════════════⊷`);
    return;
  }

  if (command === "runtime" || command === "uptime") {
    await reply(jid, "Bot Runtime: " + getRuntime());
    return;
  }

  if (command === "prefix") {
    await reply(jid, "Current Prefix: " + settings.prefix);
    return;
  }

  if (command === "setprefix") {
    if (!isOwner) {
      await reply(jid, "Only bot owner can change prefix.");
      return;
    }

    const p = args[0];
    if (!p || p.length > 3 || /\s/.test(p)) {
      await reply(jid, `Usage: ${settings.prefix}setprefix !`);
      return;
    }

    settings.prefix = p;
    saveSettings();
    await reply(jid, "Prefix changed to: " + p);
    return;
  }

  if (command === "mode") {
    if (!isOwner) {
      await reply(jid, "Only bot owner can change mode.");
      return;
    }

    const m = (args[0] || "").toLowerCase();
    if (!["public", "private"].includes(m)) {
      await reply(jid, `Usage: ${settings.prefix}mode public OR private`);
      return;
    }

    settings.mode = m;
    saveSettings();
    await reply(jid, "Bot mode changed to: " + m);
    return;
  }

  if (["status", "botinfo", "info"].includes(command)) {
    await reply(jid, `Bot: ${BOT_NAME}\nStatus: ${connectionState}\nMode: ${settings.mode}\nPrefix: ${settings.prefix}\nVersion: ${VERSION}\nRuntime: ${getRuntime()}`);
    return;
  }

  if (command === "version") {
    await reply(jid, `${BOT_NAME} v${VERSION}`);
    return;
  }

  if (command === "time") {
    await reply(jid, new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }));
    return;
  }

  if (command === "date") {
    await reply(jid, new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }));
    return;
  }

  if (command === "jid") {
    await reply(jid, "Chat JID: " + jid);
    return;
  }

  if (command === "system") {
    const cpus = os.cpus();
    await reply(jid, `Platform: ${os.platform()}\nCPU: ${cpus[0]?.model || "Unknown"}\nCores: ${cpus.length}\nRAM: ${(os.totalmem() / 1024 ** 3).toFixed(2)} GB`);
    return;
  }

  if (command === "support" || command === "contact") {
    await reply(jid, "BABAN X MD Support\nContact not configured.");
    return;
  }

  if (command === "repo") {
    await reply(jid, "BABAN X MD Repository not configured.");
    return;
  }

  const listed = menuSections.some(s => s.commands.includes(command));

  if (listed) {
    await reply(jid, `Command: ${command}\nStatus: Not configured yet.`);
    return;
  }

  await reply(jid, `Unknown command: ${command}\nType ${settings.prefix}menu`);
}

// ================= WHATSAPP =================

async function startWhatsApp() {
  if (starting || sock) return;
  starting = true;

  try {
    await fs.promises.mkdir(SESSION_DIR, { recursive: true });
    loadSettings();

    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

    OWNER_NUMBER = getDigits(state.creds.me?.id) || OWNER_NUMBER;

    console.log("Session loaded.");
    console.log("Owner configured:", Boolean(OWNER_NUMBER));

    const { version } = await fetchLatestBaileysVersion();
    console.log("Baileys Web version:", version.join("."));

    const newSocket = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "info" }),
      printQRInTerminal: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      markOnlineOnConnect: true,
      syncFullHistory: false,

      // Avoid startup init-query issue
      fireInitQueries: false
    });

    sock = newSocket;
    connectionState = "connecting";

    newSocket.ev.on("creds.update", async () => {
      try {
        await saveCreds();
        OWNER_NUMBER = getDigits(newSocket.user?.id) || OWNER_NUMBER;
      } catch (e) {
        console.error("Creds save error:", e.message);
      }
    });

    newSocket.ev.on("connection.update", ({ connection, lastDisconnect }) => {
      if (newSocket !== sock) return;

      if (connection) {
        connectionState = connection;
        console.log("WA CONNECTION:", connection);
      }

      if (connection === "open") {
        OWNER_NUMBER = getDigits(newSocket.user?.id) || OWNER_NUMBER;
        console.log("WhatsApp OPEN.");
        console.log("Owner identity:", Boolean(OWNER_NUMBER));
      }

      if (connection === "close") {
        const code = lastDisconnect?.error?.output?.statusCode;

        console.log("WA CLOSED. Code:", code);
        connectionState = "disconnected";
        sock = null;

        if (code === DisconnectReason.loggedOut) {
          console.log("Logged out. Session needs re-pairing.");
          return;
        }

        if (reconnectTimer) clearTimeout(reconnectTimer);

        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          startWhatsApp();
        }, 5000);
      }
    });

    newSocket.ev.on("messages.upsert", async ({ messages, type }) => {
      console.log("MESSAGE EVENT:", type, "COUNT:", messages?.length || 0);

      for (const message of messages || []) {
        console.log("MSG KEY:", JSON.stringify(message.key || {}));

        if (type !== "notify") {
          console.log("Skip message type:", type);
          continue;
        }

        try {
          await handleMessage(message);
        } catch (e) {
          console.error("HANDLER ERROR:", e.stack || e.message);
        }
      }
    });

    console.log("Listener registered.");

  } catch (e) {
    console.error("WA START ERROR:", e.stack || e.message);
    sock = null;
    connectionState = "error";

    if (reconnectTimer) clearTimeout(reconnectTimer);

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      startWhatsApp();
    }, 5000);

  } finally {
    starting = false;
  }
}

// ================= WEB SERVER =================

app.get("/", (req, res) => {
  res.send(`${BOT_NAME} server running. WhatsApp status: ${connectionState}`);
});

app.get("/health", (req, res) => {
  res.send(`${BOT_NAME} is running`);
});

app.get("/status", (req, res) => {
  res.json({
    bot: BOT_NAME,
    version: VERSION,
    status: connectionState,
    mode: settings.mode,
    prefix: settings.prefix,
    ownerConfigured: Boolean(OWNER_NUMBER),
    runtime: getRuntime()
  });
});

app.listen(PORT, () => {
  console.log(`${BOT_NAME} server running on port ${PORT}`);
  startWhatsApp();
});
