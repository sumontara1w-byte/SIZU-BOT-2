module.exports = {
  config: {
    name: "autoreact",
    version: "5.1.0",
    author: "EryXenX",
    role: 0,
    category: "system",
    shortDescription: "Smart auto Facebook reaction",
    longDescription: "Whole-word/context based auto reaction: like, love, care, haha, wow, sad, angry",
    guide: {
      en: "{pn} on | {pn} off  (default: on)"
    }
  },

  onStart: async function ({ args, message, event, threadsData }) {
    const arg = (args[0] || "").toLowerCase();
    if (arg !== "on" && arg !== "off") {
      const enabled = await isEnabled(threadsData, event.threadID);
      return message.reply(`Auto react ekhon ${enabled ? "ON" : "OFF"} ache.\nUsage: /autoreact on | /autoreact off`);
    }
    const value = arg === "on";
    await threadsData.set(event.threadID, value, "data.autoReact");
    cache().set(String(event.threadID), value);
    return message.reply(value ? "✅ Auto react ON kora hoise." : "❌ Auto react OFF kora hoise.");
  },

  onChat: async function ({ api, event, threadsData }) {
    try {
      const { messageID, body, senderID, threadID } = event || {};
      if (!messageID || !body || typeof body !== "string") return;
      if (senderID === api.getCurrentUserID()) return;
      if (/^[/.!#]/.test(body.trim())) return;
      if (!(await isEnabled(threadsData, threadID))) return;

      const react = pickReaction(body);
      if (!react) return;

      global.__autoReactCooldown ??= {};
      const key = `${threadID}:${senderID}`;
      if (Date.now() - (global.__autoReactCooldown[key] || 0) < 3000) return;
      global.__autoReactCooldown[key] = Date.now();

      await new Promise(r => setTimeout(r, 600 + Math.random() * 700));
      await api.setMessageReaction(react, messageID);
    } catch (e) {}
  }
};

function cache() {
  global.__autoReactEnabled ??= new Map();
  return global.__autoReactEnabled;
}

async function isEnabled(threadsData, threadID) {
  const key = String(threadID);
  if (cache().has(key)) return cache().get(key);
  let value = true;
  try {
    const saved = await threadsData.get(threadID, "data.autoReact", true);
    if (typeof saved === "boolean") value = saved;
  } catch (e) {}
  cache().set(key, value);
  return value;
}

const RULES = [
  { r: "haha", w: 3, words: ["haha", "hahaha", "hehe", "lol", "lmao", "rofl", "xd", "moja", "hashi", "hasi", "funny", "হাহা", "হাসি", "মজা"], phrases: ["ha ha", "haste haste", "pet betha hasi"], emoji: ["😂", "🤣", "😆", "😹"] },
  { r: "love", w: 3, words: ["love", "valobasi", "valobashi", "bhalobashi", "bhalobasi", "priyo", "jan", "jaan", "crush", "ভালোবাসি", "প্রিয়", "জান"], phrases: ["love you", "miss you", "miss kori", "toke valobasi", "tomake valobasi"], emoji: ["❤️", "❤", "💖", "💘", "😍", "🥰"] },
  { r: "care", w: 3, words: ["osustho", "asustho", "betha", "byatha", "jor", "sick", "hospital", "dua", "care", "অসুস্থ", "ব্যথা", "জ্বর", "দোয়া"], phrases: ["get well", "valo hoye jao", "bhalo hoye jao", "sabdhane thako", "nijer kheyal", "mon kharap koro na"], emoji: ["🤗", "🫂"] },
  { r: "sad", w: 3, words: ["sad", "kanna", "cry", "crying", "kosto", "koshto", "dukkho", "ekla", "lonely", "depressed", "কান্না", "কষ্ট", "দুঃখ", "একলা"], phrases: ["mon kharap", "valo lagche na", "bhalo lagche na", "valo lage na", "kede dilam", "chole gelo"], emoji: ["😭", "😢", "💔", "🥺"] },
  { r: "angry", w: 3, words: ["angry", "rag", "rage", "birokto", "birokti", "faltu", "রাগ", "বিরক্ত"], phrases: ["rag uthse", "matha gorom", "sojjo hoy na", "sojjo hocche na"], emoji: ["😡", "🤬", "😠"] },
  { r: "wow", w: 3, words: ["wow", "omg", "obak", "ashchorjo", "অবাক", "ওয়াও"], phrases: ["sotti naki", "ki bolo", "biswas hoy na", "believe hoy na"], emoji: ["😮", "😱", "😲", "🤯"] },
  { r: "like", w: 2, words: ["thanks", "thank", "dhonnobad", "sundor", "shundor", "nice", "great", "awesome", "perfect", "best", "ধন্যবাদ", "সুন্দর"], phrases: ["thank you", "khub valo", "khub bhalo", "onek sundor", "darun hoise", "valo hoise", "bhalo hoise"], emoji: ["👍", "👌", "🔥", "💯", "🎉", "🥳"] }
];

const AGREE = ["ok", "okay", "oke", "yes", "yeah", "yep", "hmm", "hm", "accha", "acha", "thik", "ha", "hya", "হ্যাঁ", "আচ্ছা", "ঠিক"];
const NEG = ["na", "nai", "not", "no", "never", "না", "নাই", "নয়"];

function pickReaction(body) {
  const text = body.toLowerCase().normalize("NFC");
  const tokens = text.match(/[\p{L}\p{N}]+/gu) || [];
  if (!tokens.length && !/\p{Extended_Pictographic}/u.test(text)) return null;
  const tokenSet = new Set(tokens);
  const joined = " " + tokens.join(" ") + " ";
  const scores = {};

  const negatedAt = (idx) => NEG.includes(tokens[idx + 1]) || NEG.includes(tokens[idx - 1]);

  for (const rule of RULES) {
    let score = 0;
    for (const e of rule.emoji) {
      const n = text.split(e).length - 1;
      score += Math.min(n, 3) * rule.w;
    }
    for (const p of rule.phrases) {
      if (joined.includes(" " + p + " ")) score += rule.w + 1;
    }
    tokens.forEach((t, i) => {
      if (rule.words.includes(t) && !negatedAt(i)) score += rule.w;
      if (rule.r === "haha" && /^(ha){3,}$/.test(t)) score += rule.w;
    });
    if (score) scores[rule.r] = score;
  }

  if (!Object.keys(scores).length) {
    const agree = tokens.filter(t => AGREE.includes(t));
    if (agree.length && tokens.length <= 4) return "like";
    if (joined.includes(" thik ache ") || joined.includes(" thik ase ")) return "like";
    return null;
  }

  return Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
}

module.exports.pickReaction = pickReaction;
