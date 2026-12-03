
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
// STYLISH FONT
// =====================================

function stylish(text) {
  const normal =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

  const fancy =
    "𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯";

  return String(text).split("").map(char => {
    const index = normal.indexOf(char);
    return index === -1 ? char : fancy[index];
  }).join("");
}

// =====================================
// MENU CATEGORIES
// =====================================

const menuSections = [
  {
    title: "𝐎𝐖𝐍𝐄𝐑",
    commands: [
      "owner", "creator", "setprefix", "prefix",
      "mode", "status", "runtime", "ping",
      "alive", "botinfo", "version", "support"
    ]
  },
  {
    title: "𝐆𝐄𝐍𝐄𝐑𝐀𝐋",
    commands: [
      "menu", "help", "info", "repo",
      "uptime", "speed", "system", "jid",
      "time", "date"
    ]
  },
  {
    title: "𝐆𝐑𝐎𝐔𝐏",
    commands: [
      "groupinfo", "grouplink", "revoke", "tagall",
      "hidetag", "promote", "demote", "kick",
      "add", "welcome", "goodbye", "antilink",
      "mute", "unmute", "open", "close"
    ]
  },
  {
    title: "𝐃𝐎𝐖𝐍𝐋𝐎𝐀𝐃𝐄𝐑",
    commands: [
      "play", "song", "video", "ytv", "yta",
      "mp3", "mp4", "instagram", "facebook",
      "tiktok", "twitter", "spotify", "mediafire",
      "pinterest", "gdrive", "lyrics", "soundcloud"
    ]
  },
  {
    title: "𝐀𝐈",
    commands: [
      "ai", "gpt", "ask", "gemini", "translate",
      "imagine", "describe", "summarize", "rewrite",
      "grammar", "explain", "story", "caption",
      "question", "coder", "chat"
    ]
  },
  {
    title: "𝐌𝐄𝐃𝐈𝐀",
    commands: [
      "sticker", "take", "toimg", "tomp4", "tomp3",
      "togif", "blur", "crop", "resize", "compress",
      "enhance", "circle", "gray", "invert",
      "wanted", "wasted"
    ]
  },
  {
    title: "𝐓𝐄𝐗𝐓 & 𝐅𝐎𝐍𝐓",
    commands: [
      "font", "fancy", "style", "bold", "italic",
      "reverse", "mirror", "small", "big", "tiny",
      "bubble", "symbol", "unicode", "attp",
      "ttp", "quote"
    ]
  },
  {
    title: "𝐓𝐎𝐎𝐋𝐒",
    commands: [
      "qr", "readqr", "calc", "pdf", "topdf",
      "totext", "tts", "shorturl", "weather",
      "currency", "timer", "count",
      "encode", "decode", "base64"
    ]
  },
  {
    title: "𝐅𝐔𝐍",
    commands: [
      "joke", "meme", "quiz", "riddle", "trivia",
      "fact", "compliment", "truth", "dare",
      "roll", "flip", "guess", "rps", "8ball",
      "choose", "dice"
    ]
  },
  {
    title: "𝐒𝐄𝐀𝐑𝐂𝐇 & 𝐈𝐍𝐅𝐎",
    commands: [
      "google", "wiki", "search", "youtube",
      "movie", "anime", "manga", "news",
      "lyrics", "define", "dictionary", "github",
      "npm", "country", "meaning", "map"
    ]
  },
  {
    title: "𝐒𝐄𝐂𝐔𝐑𝐈𝐓𝐘",
    commands: [
      "antilink", "antispam", "antiflood",
      "antitag", "warn", "unwarn", "warnings",
      "filter", "security", "safemode"
    ]
  },
  {
    title: "𝐁𝐎𝐓 𝐈𝐍𝐅𝐎",
    commands: [
      "contact", "support", "report",
      "about", "credits"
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
    ram:
      `${(used / 1024 ** 3).toFixed(2)} GB / ` +
      `${(total / 1024 ** 3).toFixed(2)} GB`,
    platform: os.platform(),
    architecture: os.arch(),
    cpu: cpus[0]?.model || "Unknown",
    cores: cpus.length
  };
}

// =====================================
// STYLISH MENU
// =====================================

function getMenu() {
  const system = getSystemInfo();

  const date = new Date().toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata"
  });

  let menu = `
𝆺𝅥𝆬⎯꯭᪳ꜛ𓆩𝐁֟͜𝐀𝐁𝐀𝐍 𝐗 𝐌͢𝐃𓆪ː͢˺ ⃪꯭꯭𝆺𝅥𝆬

╭══════════════⊷
┃ ❍ 𝐁𝐨𝐭 : 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃
┃ ❍ 𝐔𝐬𝐞𝐫 : ${CREATOR_NAME}
┃ ❍ 𝐃𝐚𝐭𝐞 : ${date}
┃ ❍ 𝐔𝐩𝐭𝐢𝐦𝐞 : ${getRuntime()}
┃ ❍ 𝐏𝐥𝐮𝐠𝐢𝐧 : ${menuSections.reduce((n, s) => n + s.commands.length, 0)}
┃ ❍ 𝐕𝐞𝐫𝐬𝐢𝐨𝐧 : ${BOT_VERSION}
┃ ❍ 𝐑𝐚𝐦 : ${system.ram}
┃ ❍ 𝐂𝐩𝐮 : ${system.cores} Cores
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 : ${settings.prefix}
┃ ❍ 𝐒𝐞𝐫𝐯𝐞𝐫 : ${connectionState.toUpperCase()}
╰═════════════════⊷

`;

  for (const section of menuSections) {
    menu += `*〄⟩ ${section.title} |-𓋜*\n`;
    menu += `╭══════════════⊷\n`;

    for (const command of section.commands) {
      menu += `┃ ❍ ${settings.prefix}${stylish(command)}\n`;
    }

    menu += `╰════════════════⊷\n\n`;
  }

  menu += `
> 𝖡𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 ⟩ - 𝐁𝐨𝐭 𝐯${BOT_VERSION}
> _Crafted by "BABAN"_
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
    await reply(
      jid,
      `╭══════════════⊷
┃ 🏓 𝐏𝐨𝐧𝐠!
┃ ❍ 𝐁𝐨𝐭 : 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃
┃ ❍ 𝐒𝐭𝐚𝐭𝐮𝐬 : 𝐎𝐍𝐋𝐈𝐍𝐄
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 : ${settings.prefix}
╰════════════════⊷`
    );
    return;
  }

  // ALIVE
  if (command === "alive") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝘽𝘼𝘽𝘼𝙉 𝙓 𝙈𝘿
┃ ❍ 𝐒𝐭𝐚𝐭𝐮𝐬 : ${stylish(connectionState.toUpperCase())}
┃ ❍ 𝐌𝐨𝐝𝐞 : ${stylish(settings.mode.toUpperCase())}
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 : ${settings.prefix}
┃ ❍ 𝐑𝐮𝐧𝐭𝐢𝐦𝐞 : ${getRuntime()}
┃ ❍ 𝐕𝐞𝐫𝐬𝐢𝐨𝐧 : ${BOT_VERSION}
╰════════════════⊷

> 𝖡𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃
> _Bot is alive and running!_`
    );
    return;
  }

  // OWNER
  if (command === "owner" || command === "creator") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐎𝐰𝐧𝐞𝐫 : ${CREATOR_NAME}
┃ ❍ 𝐂𝐫𝐞𝐚𝐭𝐨𝐫 : ${CREATOR_NAME}
╰════════════════⊷`
    );
    return;
  }

  // RUNTIME
  if (command === "runtime" || command === "uptime") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐑𝐮𝐧𝐭𝐢𝐦𝐞 : ${getRuntime()}
╰════════════════⊷`
    );
    return;
  }

  // PREFIX
  if (command === "prefix") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 : ${settings.prefix}
┃ ❍ 𝐔𝐬𝐚𝐠𝐞 : ${settings.prefix}setprefix !
╰════════════════⊷`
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

    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 𝐔𝐩𝐝𝐚𝐭𝐞𝐝
┃ ❍ 𝐍𝐞𝐰 : ${newPrefix}
╰════════════════⊷`
    );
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

    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐌𝐨𝐝𝐞 𝐔𝐩𝐝𝐚𝐭𝐞𝐝
┃ ❍ 𝐍𝐞𝐰 : ${mode.toUpperCase()}
╰════════════════⊷`
    );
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
      `╭══════════════⊷
┃ ❍ 𝐁𝐨𝐭 : ${BOT_NAME}
┃ ❍ 𝐂𝐨𝐧𝐧𝐞𝐜𝐭𝐢𝐨𝐧 : ${connectionState}
┃ ❍ 𝐌𝐨𝐝𝐞 : ${settings.mode}
┃ ❍ 𝐏𝐫𝐞𝐟𝐢𝐱 : ${settings.prefix}
┃ ❍ 𝐕𝐞𝐫𝐬𝐢𝐨𝐧 : ${BOT_VERSION}
┃ ❍ 𝐑𝐮𝐧𝐭𝐢𝐦𝐞 : ${getRuntime()}
┃ ❍ 𝐑𝐀𝐌 : ${system.ram}
╰════════════════⊷`
    );
    return;
  }

  // VERSION
  if (command === "version") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐁𝐨𝐭 : ${BOT_NAME}
┃ ❍ 𝐕𝐞𝐫𝐬𝐢𝐨𝐧 : ${BOT_VERSION}
╰════════════════⊷`
    );
    return;
  }

  // SYSTEM
  if (command === "system") {
    const system = getSystemInfo();

    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐏𝐥𝐚𝐭𝐟𝐨𝐫𝐦 : ${system.platform}
┃ ❍ 𝐀𝐫𝐜𝐡 : ${system.architecture}
┃ ❍ 𝐂𝐏𝐔 : ${system.cpu}
┃ ❍ 𝐂𝐨𝐫𝐞𝐬 : ${system.cores}
┃ ❍ 𝐑𝐀𝐌 : ${system.ram}
╰════════════════⊷`
    );
    return;
  }

  // SPEED
  if (command === "speed") {
    const start = Date.now();

    await reply(
      jid,
      `🏓 𝐏𝐨𝐧𝐠!\n𝐑𝐞𝐩𝐥𝐲 𝐓𝐢𝐦𝐞 : ${Date.now() - start} ms`
    );
    return;
  }

  // TIME
  if (command === "time") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐓𝐢𝐦𝐞 : ${
        new Date().toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata"
        })
      }
╰════════════════⊷`
    );
    return;
  }

  // DATE
  if (command === "date") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐃𝐚𝐭𝐞 : ${
        new Date().toLocaleDateString("en-IN", {
          timeZone: "Asia/Kolkata"
        })
      }
╰════════════════⊷`
    );
    return;
  }

  // JID
  if (command === "jid") {
    await reply(jid, "𝐂𝐡𝐚𝐭 𝐉𝐈𝐃 : " + jid);
    return;
  }

  // SUPPORT
  if (command === "support" || command === "contact") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 𝐒𝐮𝐩𝐩𝐨𝐫𝐭
┃ ❍ 𝐂𝐨𝐧𝐭𝐚𝐜𝐭 : Not configured
╰════════════════⊷`
    );
    return;
  }

  // REPO
  if (command === "repo") {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃
┃ ❍ 𝐑𝐞𝐩𝐨 : Not configured
╰════════════════⊷`
    );
    return;
  }

  // OTHER LISTED COMMANDS
  const listed = menuSections.some(section =>
    section.commands.includes(command)
  );

  if (listed) {
    await reply(
      jid,
      `╭══════════════⊷
┃ ❍ 𝐂𝐨𝐦𝐦𝐚𝐧𝐝 : ${stylish(command)}
┃ ❍ 𝐒𝐭𝐚𝐭𝐮𝐬 : 𝐍𝐨𝐭 𝐂𝐨𝐧𝐟𝐢𝐠𝐮𝐫𝐞𝐝
┃ ❍ 𝐅𝐞𝐚𝐭𝐮𝐫𝐞 𝐢𝐬 𝐧𝐨𝐭 𝐚𝐯𝐚𝐢𝐥𝐚𝐛𝐥𝐞 𝐲𝐞𝐭
╰════════════════⊷`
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

    // MESSAGE EVENT LISTENER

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
