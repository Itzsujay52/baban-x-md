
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
let authState = null;
let connectionState = "starting";
let starting = false;
let pairingInProgress = false;

let settings = {
  prefix: ".",
  mode: "public",
  antiLink: false,
  welcome: false,
  goodbye: false
};

const startedAt = Date.now();

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      settings = {
        ...settings,
        ...JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8"))
      };
    }
  } catch (e) {
    console.log("Settings load error:", e.message);
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  } catch (e) {
    console.log("Settings save error:", e.message);
  }
}

function runtime() {
  const s = Math.floor((Date.now() - startedAt) / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${d}d ${h}h ${m}m ${sec}s`;
}

function menu() {
  const p = settings.prefix;

  return `
╭━━〔 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 〕━━╮
┃ ✦ Owner : ${OWNER_NUMBER ? "Configured" : "Not Set"}
┃ ✦ Prefix : ${p}
┃ ✦ Mode : ${settings.mode.toUpperCase()}
┃ ✦ Status : ${connectionState.toUpperCase()}
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 𝐁𝐎𝐓 & 𝐒𝐘𝐒𝐓𝐄𝐌 〕━━╮
┃ ${p}alive
┃ ${p}menu
┃ ${p}help
┃ ${p}ping
┃ ${p}runtime
┃ ${p}owner
┃ ${p}jid
┃ ${p}mode
┃ ${p}prefix
┃ ${p}status
┃ ${p}reboot
┃ ${p}update
┃ ${p}setvar
┃ ${p}getvar
┃ ${p}delvar
┃ ${p}allvar
┃ ${p}plugin
┃ ${p}remove
┃ ${p}sudo
┃ ${p}delsudo
┃ ${p}getsudo
┃ ${p}block
┃ ${p}unblock
┃ ${p}getjids
┃ ${p}broadcast
┃ ${p}forward
┃ ${p}setabout
┃ ${p}setstatus
┃ ${p}pp
┃ ${p}fullpp
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 𝐆𝐑𝐎𝐔𝐏 𝐌𝐀𝐍𝐀𝐆𝐄𝐌𝐄𝐍𝐓 〕━━╮
┃ ${p}kick
┃ ${p}add
┃ ${p}promote
┃ ${p}demote
┃ ${p}mute
┃ ${p}unmute
┃ ${p}tag
┃ ${p}tagall
┃ ${p}hidetag
┃ ${p}invite
┃ ${p}revoke
┃ ${p}join
┃ ${p}left
┃ ${p}gpp
┃ ${p}subject
┃ ${p}desc
┃ ${p}whois
┃ ${p}warn
┃ ${p}warn reset
┃ ${p}antilink
┃ ${p}antiword
┃ ${p}antispam
┃ ${p}antibot
┃ ${p}antifake
┃ ${p}welcome
┃ ${p}goodbye
┃ ${p}pdm
┃ ${p}vote
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 𝐌𝐄𝐃𝐈𝐀 & 𝐒𝐓𝐈𝐂𝐊𝐄𝐑 〕━━╮
┃ ${p}sticker
┃ ${p}take
┃ ${p}emoji
┃ ${p}attp
┃ ${p}ttp
┃ ${p}mp4
┃ ${p}mp3
┃ ${p}voice
┃ ${p}unvoice
┃ ${p}photo
┃ ${p}url
┃ ${p}trim
┃ ${p}cut
┃ ${p}merge
┃ ${p}reverse
┃ ${p}compress
┃ ${p}bass
┃ ${p}low
┃ ${p}pitch
┃ ${p}histo
┃ ${p}vector
┃ ${p}aves
┃ ${p}removebg
┃ ${p}vv
┃ ${p}antivv
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 𝐃𝐎𝐖𝐍𝐋𝐎𝐀𝐃 & 𝐒𝐄𝐀𝐑𝐂𝐇 〕━━╮
┃ ${p}play
┃ ${p}song
┃ ${p}video
┃ ${p}ytv
┃ ${p}yta
┃ ${p}yts
┃ ${p}insta
┃ ${p}fb
┃ ${p}tiktok
┃ ${p}twitter
┃ ${p}pinterest
┃ ${p}mediafire
┃ ${p}apk
┃ ${p}upload
┃ ${p}google
┃ ${p}img
┃ ${p}wiki
┃ ${p}movie
┃ ${p}lyrics
┃ ${p}find
┃ ${p}weather
┃ ${p}ss
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 𝐓𝐎𝐎𝐋𝐒 • 𝐀𝐈 • 𝐅𝐔𝐍 〕━━╮
┃ ${p}ai
┃ ${p}gpt
┃ ${p}or
┃ ${p}lydia
┃ ${p}afk
┃ ${p}trt
┃ ${p}tts
┃ ${p}pdf
┃ ${p}topdf
┃ ${p}txt
┃ ${p}qr
┃ ${p}readqr
┃ ${p}calc
┃ ${p}meme
┃ ${p}wasted
┃ ${p}triggered
┃ ${p}delete
╰━━━━━━━━━━━━━━━━━━╯

      ✦ 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 ✦
`;
}

app.get("/", (req, res) => {
  res.send(`
    <html><body style="background:#101018;color:white;text-align:center;font-family:Arial;padding:35px">
    <h1>𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃</h1>
    <p>WhatsApp Bot Server</p>
    <p>Status: ${connectionState}</p>
    <a style="color:#00e0bb" href="/pair">Connect WhatsApp</a>
    </body></html>
  `);
});

app.get("/health", (req, res) => {
  res.send("BABAN X MD is running!");
});

app.get("/status", (req, res) => {
  res.json({
    connection: connectionState,
    mode: settings.mode,
    prefix: settings.prefix
  });
});

app.get("/pair", (req, res) => {
  res.send(`
    <html><body style="font-family:Arial;text-align:center;padding:30px">
    <h2>BABAN X MD Pairing</h2>
    <form method="POST" action="/pair">
    <input name="number" placeholder="Country code + phone number" required />
    <button type="submit">Get Pairing Code</button>
    </form></body></html>
  `);
});

app.post("/pair", async (req, res) => {
  const number = String(req.body.number || "").replace(/\D/g, "");

  if (!/^\d{8,15}$/.test(number)) {
    return res.send("Enter a valid number with country code.");
  }

  if (pairingInProgress) {
    return res.send("Pairing already in progress.");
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
    if (connectionState !== "connecting") {
      throw new Error("WhatsApp is not ready for pairing yet.");
    }

    const code = await currentSocket.requestPairingCode(number);

    res.send(`
      <h2>BABAN X MD Pairing Code</h2>
      <h1>${code}</h1>
      <p>Enter this code in WhatsApp Linked Devices.</p>
    `);
  } catch (e) {
    console.error("Pairing error:", e.message);
    res.send("Pairing failed. Check Railway Logs.");
  } finally {
    pairingInProgress = false;
  }
});

function unwrapMessage(message) {
  let content = message;
  while (
    content?.ephemeralMessage?.message ||
    content?.viewOnceMessage?.message ||
    content?.viewOnceMessageV2?.message
  ) {
    content =
      content.ephemeralMessage?.message ||
      content.viewOnceMessage?.message ||
      content.viewOnceMessageV2?.message;
  }
  return content || {};
}

function getText(message) {
  const m = unwrapMessage(message.message);
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    ""
  ).trim();
}

async function isGroupAdmin(socket, jid, sender) {
  try {
    const metadata = await socket.groupMetadata(jid);
    const admins = metadata.participants
      .filter(p => p.admin)
      .map(p => p.id);
    const botId = socket.user?.id?.split(":")[0] + "@s.whatsapp.net";

    return {
      isAdmin: admins.includes(sender),
      botIsAdmin: admins.includes(botId),
      metadata
    };
  } catch {
    return { isAdmin: false, botIsAdmin: false, metadata: null };
  }
}

async function handleCommand(socket, message) {
  const jid = message.key.remoteJid;
  const sender = message.key.participant || jid;
  const senderNumber = sender.split("@")[0].replace(/\D/g, "");
  const isOwner = Boolean(OWNER_NUMBER && senderNumber === OWNER_NUMBER);
  const isGroup = jid.endsWith("@g.us");

  if (!message.message || message.key.fromMe) return;

  const body = getText(message);
  if (!body) return;

  console.log("Incoming message:", jid, body.slice(0, 100));

  if (settings.mode === "private" && !isOwner) return;

  const prefix = settings.prefix;
  if (!body.startsWith(prefix)) {
    if (body.toLowerCase() === "hi" || body.toLowerCase() === "hello") {
      await socket.sendMessage(jid, { text: "Hello! BABAN X MD is online. Type " + prefix + "menu" });
    }
    return;
  }

  const args = body.slice(prefix.length).trim().split(/\s+/);
  const command = (args.shift() || "").toLowerCase();
  const input = args.join(" ");

  const reply = text => socket.sendMessage(jid, { text }, { quoted: message });

  const ownerOnly = async () => {
    if (!isOwner) {
      await reply("❌ Only the bot owner can use this command.");
      return false;
    }
    return true;
  };

  const groupOnly = async () => {
    if (!isGroup) {
      await reply("❌ This command only works in groups.");
      return false;
    }
    return true;
  };

  const adminCheck = async () => {
    if (!(await groupOnly())) return null;
    const info = await isGroupAdmin(socket, jid, sender);
    if (!isOwner && !info.isAdmin) {
      await reply("❌ Only group admins can use this command.");
      return null;
    }
    if (!info.botIsAdmin) {
      await reply("❌ Make BABAN X MD a group admin first.");
      return null;
    }
    return info;
  };

  switch (command) {
    case "menu":
    case "help":
      return reply(menu());

    case "alive":
      return reply("╭━━〔 𝐁𝐀𝐁𝐀𝐍 𝐗 𝐌𝐃 〕━━╮\n┃ Status: ONLINE\n┃ Mode: " + settings.mode.toUpperCase() + "\n┃ Prefix: " + prefix + "\n╰━━━━━━━━━━━━━━━━━━╯");

    case "ping":
      return reply("Pong! 🏓 BABAN X MD is active.");

    case "runtime":
      return reply("⏱️ Runtime: " + runtime());

    case "status":
      return reply("Connection: " + connectionState + "\nMode: " + settings.mode + "\nPrefix: " + settings.prefix);

    case "owner":
      return reply(OWNER_NUMBER ? "Owner is configured." : "OWNER_NUMBER is not configured.");

    case "jid":
      return reply("Chat JID: " + jid + "\nSender JID: " + sender);

    case "mode":
      if (!(await ownerOnly())) return;
      if (!["public", "private"].includes(args[0])) {
        return reply("Use " + prefix + "mode public OR " + prefix + "mode private");
      }
      settings.mode = args[0];
      saveSettings();
      return reply("✅ Bot mode changed to " + settings.mode.toUpperCase());

    case "prefix":
      if (!(await ownerOnly())) return;
      if (!args[0] || args[0].length > 3) {
        return reply("Use " + prefix + "prefix !  (example)");
      }
      settings.prefix = args[0];
      saveSettings();
      return reply("✅ Prefix changed to: " + settings.prefix);

    case "kick":
    case "promote":
    case "demote": {
      const info = await adminCheck();
      if (!info) return;

      let target = message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
      if (!target) {
        return reply("Tag the member you want to " + command + ".");
      }

      const action = command === "kick" ? "remove" : command;
      await socket.groupParticipantsUpdate(jid, [target], action);
      return reply("✅ " + command + " completed.");
    }

    case "subject": {
      const info = await adminCheck();
      if (!info) return;
      if (!input) return reply("Use " + prefix + "subject New Group Name");
      await socket.groupUpdateSubject(jid, input);
      return reply("✅ Group subject updated.");
    }

    case "desc": {
      const info = await adminCheck();
      if (!info) return;
      if (!input) return reply("Use " + prefix + "desc New group description");
      await socket.groupUpdateDescription(jid, input);
      return reply("✅ Group description updated.");
    }

    case "invite": {
      const info = await adminCheck();
      if (!info) return;
      const code = await socket.groupInviteCode(jid);
      return reply("Group invite link:\nhttps://chat.whatsapp.com/" + code);
    }

    case "revoke": {
      const info = await adminCheck();
      if (!info) return;
      await socket.groupRevokeInvite(jid);
      return reply("✅ Group invite link has been reset.");
    }

    case "left": {
      const info = await adminCheck();
      if (!info) return;
      await reply("Leaving group...");
      return socket.groupLeave(jid);
    }

    case "welcome":
    case "goodbye":
    case "antilink":
      if (!(await ownerOnly())) return;
      if (!["on", "off"].includes(args[0])) {
        return reply("Use " + prefix + command + " on/off");
      }
      if (command === "welcome") settings.welcome = args[0] === "on";
      if (command === "goodbye") settings.goodbye = args[0] === "on";
      if (command === "antilink") settings.antiLink = args[0] === "on";
      saveSettings();
      return reply("✅ " + command + " set to " + args[0]);

    case "tag":
      if (!(await groupOnly())) return;
      if (!input) return reply("Use " + prefix + "tag message");
      return socket.sendMessage(jid, {
        text: input,
        mentions: [sender]
      }, { quoted: message });

    case "whois":
      return reply("Sender: " + sender);

    case "calc": {
      if (!input || !/^[\d+\-*/().% ]+$/.test(input)) {
        return reply("Enter a basic arithmetic expression. Example: " + prefix + "calc 10+5*2");
      }
      try {
        const result = Function('"use strict"; return (' + input + ')')();
        if (!Number.isFinite(result)) throw new Error("Invalid result");
        return reply("🧮 Result: " + result);
      } catch {
        return reply("Invalid calculation.");
      }
    }

    case "qr": {
      if (!input) return reply("Use " + prefix + "qr your text");
      const url = "https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=" + encodeURIComponent(input);
      return socket.sendMessage(jid, {
        image: { url },
        caption: "QR Code"
      }, { quoted: message });
    }

    case "ai":
    case "gpt":
    case "play":
    case "song":
    case "video":
    case "weather":
    case "wiki":
    case "movie":
    case "lyrics":
    case "insta":
    case "fb":
    case "tiktok":
    case "twitter":
    case "removebg":
    case "sticker":
    case "mp3":
    case "mp4":
      return reply("⚙️ " + command + " needs its API/module setup. It is listed in the menu but is not activated yet.");

    case "broadcast":
    case "tagall":
    case "hidetag":
    case "getjids":
    case "forward":
    case "block":
    case "unblock":
    case "reboot":
    case "update":
    case "setvar":
    case "delvar":
    case "plugin":
    case "remove":
    case "sudo":
    case "delsudo":
      return reply("This high-impact command is not enabled in this safe starter build.");

    default:
      return reply("Unknown command. Type " + prefix + "menu");
  }
}

async function startWhatsApp() {
  if (starting) return;
  starting = true;

  try {
    await fs.promises.mkdir(SESSION_DIR, { recursive: true });
    loadSettings();

    const state = await useMultiFileAuthState(SESSION_DIR);
    authState = state;

    const { version } = await fetchLatestBaileysVersion();

    const newSocket = makeWASocket({
      version,
      auth: state.state,
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      markOnlineOnConnect: false,
      syncFullHistory: false
    });

    sock = newSocket;
    connectionState = "connecting";

    newSocket.ev.on("creds.update", state.saveCreds);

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
        console.log("WhatsApp disconnected:", code);

        connectionState = "disconnected";
        sock = null;
        pairingInProgress = false;

        if (code === DisconnectReason.loggedOut) {
          console.log("WhatsApp logged out. Session needs fresh pairing.");
          return;
        }

        setTimeout(() => startWhatsApp(), 5000);
      }
    });

    newSocket.ev.on("messages.upsert", async ({ messages, type }) => {
      console.log("messages.upsert event:", type, "count:", messages?.length || 0);

      for (const message of messages || []) {
        try {
          await handleCommand(newSocket, message);
        } catch (error) {
          console.error("Message handling error:", error.message);
        }
      }
    });

  } catch (error) {
    console.error("WhatsApp startup error:", error);
    setTimeout(() => startWhatsApp(), 5000);
  } finally {
    starting = false;
  }
}

app.listen(PORT, () => {
  console.log("BABAN X MD server running on", PORT);
  startWhatsApp();
});
