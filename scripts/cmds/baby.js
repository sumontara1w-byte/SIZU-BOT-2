const axios = require("axios");

const APIS = "https://raw.githubusercontent.com/aryannix/stuffs/master/raw/apis.json";
const SECONDARY_API = "https://noobs-api.top/dipto";
let PRIMARY_API = null;

async function baseApiUrl() {
    if (PRIMARY_API) return PRIMARY_API;

    const { data } = await axios.get(APIS, { timeout: 15000 });

    if (!data || typeof data.api !== "string" || !data.api.trim()) {
        throw new Error("Invalid API configuration.");
    }

    PRIMARY_API = data.api.trim().replace(/\/+$/, "");
    return PRIMARY_API;
}

function looksLikeErrorPayload(raw) {
    if (!raw || typeof raw !== "object") return true;
    if (raw.error) return true;

    const text = `${raw.reply ?? ""} ${raw.message ?? ""}`;

    return /cannot read propert|undefined|is not a function|internal server error|^error:/i.test(text);
}

function normalize(raw, source) {
    return {
        ...raw,
        reply: raw.reply ?? "🤔 I couldn't come up with a reply.",
        message: raw.message ?? "✅ Done.",
        _source: source
    };
}

async function callApi(endpoint, params = {}, useFallback = true, trustPrimary = false) {
    let firstError;

    try {
        const base = await baseApiUrl();

        const { data } = await axios.get(`${base}${endpoint}`, {
            params,
            timeout: 20000
        });

        if (trustPrimary && data && typeof data === "object") {
            return normalize(data, "apisx");
        }

        if (!looksLikeErrorPayload(data)) {
            return normalize(data, "apisx");
        }

        firstError = new Error("Primary API returned an invalid response.");

    } catch (e) {
        firstError = e;
        PRIMARY_API = null;
    }

    if (!useFallback) throw firstError;

    try {
        const { data } = await axios.get(`${SECONDARY_API}${endpoint}`, {
            params,
            timeout: 20000
        });

        if (!looksLikeErrorPayload(data)) {
            return normalize(data, "dipto");
        }

        throw new Error("Secondary API returned an invalid response.");

    } catch (e) {
        console.log("Baby Primary Error:", firstError?.message);
        console.log("Baby Secondary Error:", e.message);

        throw new Error("Both Baby APIs are unavailable.");
    }
}

const utils = {
    realMention: (name, uid, message) => ({
        body: `『 ${name} 』\n\n${message}`,
        mentions: [{ tag: name, id: uid }]
    })
};

const triggers = [
    "baby", "bby", "bot", "jan", "babu", "janu",
    "suna", "sara", "mikasa", "hinata", "xadika", "alya"
];

const ATTACHMENT_ENDPOINTS = {
    sticker: "sticker",
    photo: "picture",
    animated_image: "picture",
    video: "video",
    audio: "voice"
};

const TEACH_TYPES = ["sticker", "picture", "video", "voice"];

function withNotice(data, text) {
    return data?.updateMsg
        ? `${text}\n\n${data.updateMsg}`
        : text;
}

/*
 * LOVE EFFECT
 * FCA must expose a compatible effect method.
 * This function does not assume unsupported methods exist.
 */
async function applyLoveEffect(api, messageID) {
    try {
        if (typeof api.sendMessageEffect === "function") {
            await api.sendMessageEffect(messageID, "love");
            return true;
        }
    } catch (err) {
        console.log("Baby Love Effect Error:", err.message);
    }

    return false;
}

/*
 * Only normal Baby replies use this function.
 */
function sendReplyable(api, event, message) {
    return api.sendMessage(
        message,
        event.threadID,
        async (error, info) => {
            if (error || !info) return;

            global.GoatBot.onReply.set(info.messageID, {
                commandName: module.exports.config.name,
                type: "reply",
                messageID: info.messageID,
                author: event.senderID
            });

            await applyLoveEffect(api, info.messageID);
        },
        event.messageID
    );
}

/*
 * Ordinary command responses do not receive Love Effect.
 */
function sendNormal(api, event, message) {
    return api.sendMessage(
        message,
        event.threadID,
        (error) => {
            if (error) console.log("Baby Send Error:", error);
        },
        event.messageID
    );
}

function getAttachmentEndpoint(attachments) {
    if (!attachments || !attachments.length) return null;

    return ATTACHMENT_ENDPOINTS[attachments[0]?.type] || null;
}

async function sendAttachmentReply(api, event, attachments) {
    const endpoint = getAttachmentEndpoint(attachments);

    if (!endpoint) return false;

    try {
        const data = await callApi(
            `/baby/${endpoint}`,
            { senderID: event.senderID, font: 1 },
            false
        );

        await sendReplyable(
            api,
            event,
            withNotice(data, data.reply || "No response.")
        );

        return true;

    } catch (e) {
        console.log("Baby Attachment Error:", e.message);
        return false;
    }
}

function splitFirstDash(str) {
    const idx = str.indexOf("-");

    if (idx === -1) return [str.trim(), ""];

    return [
        str.slice(0, idx).trim(),
        str.slice(idx + 1).trim()
    ];
}

async function getTeacherName(usersData, uid) {
    try {
        return (await usersData.getName(uid)) || "Unknown";
    } catch {
        return "Unknown";
    }
}

module.exports.config = {
    name: "baby",
    aliases: ["bby"],
    version: "14.0",
    author: "xalman",
    countDown: 0,
    role: 0,
    description: "Baby AI Chat with Love Effect",
    category: "BOX CHAT",

    guide: {
        en: `
{pn} [anyMessage]
teach [YourMessage] - [Reply1], [Reply2]
teach react [YourMessage] - [react1], [react2]
teach amar [YourMessage] - [reply]
teach sticker - [Reply1]
teach picture - [Reply1]
teach video - [Reply1]
teach voice - [Reply1]
edit [YourMessage] - [OldReply] - [NewReply]
msg [YourMessage]
list
list all
`
    }
};

module.exports.onStart = async ({ api, event, args, usersData }) => {
    try {
        const input = args.join(" ").toLowerCase();
        const uid = event.senderID;

        if (!args[0]) {
            if (event.attachments?.length) {
                const handled = await sendAttachmentReply(
                    api,
                    event,
                    event.attachments
                );

                if (handled) return;
            }

            const replies = [
                "Bolo baby ❤️",
                "Hum jaan ❤️",
                "Ki hoyeche bolo 🥺",
                "Type help baby 💗"
            ];

            return sendReplyable(
                api,
                event,
                replies[Math.floor(Math.random() * replies.length)]
            );
        }

        /*
         * LIST
         */
        if (args[0] === "list") {
            const data = await callApi(
                "/baby",
                { list: "all" },
                true,
                true
            );

            if (args[1] === "all") {
                const limit = Math.min(parseInt(args[2]) || 100, 200);

                const limited = data?.teacher?.teacherList?.slice(0, limit) || [];

                const teachers = await Promise.all(
                    limited.map(async item => {
                        const number = Object.keys(item)[0];
                        const value = item[number];

                        const name = await usersData.getName(number)
                            .catch(() => number) || number;

                        return { name, value };
                    })
                );

                teachers.sort((a, b) => b.value - a.value);

                const output = teachers
                    .map((t, i) => `${i + 1}/ ${t.name}: ${t.value}`)
                    .join("\n");

                return sendNormal(
                    api,
                    event,
                    `👑 List of Baby Teachers\n\n${output}`
                );
            }

            return sendNormal(
                api,
                event,
                `❇️ Total Teach = ${data.length || "API off"}\n♻️ Total Response = ${data.responseLength || "API off"}`
            );
        }

        /*
         * MSG
         */
        if (args[0] === "msg") {
            const key = input.replace(/^msg\s*/, "").trim();

            if (!key) {
                return sendNormal(api, event, "❌ Invalid format! Use: msg [YourMessage]");
            }

            const data = await callApi("/baby", { list: key });

            return sendNormal(
                api,
                event,
                `Message ${key} = ${data.data}`
            );
        }

        /*
         * EDIT
         */
        if (args[0] === "edit") {
            const parts = input.replace(/^edit\s*/, "").split(/\s*-\s*/);

            const editKey = parts[0]?.trim();
            const oldReply = parts[1]?.trim();
            const newReply = parts[2]?.trim();

            if (!editKey || !oldReply || !newReply) {
                return sendNormal(
                    api,
                    event,
                    "❌ Invalid format! Use: edit [YourMessage] - [OldReply] - [NewReply]"
                );
            }

            const data = await callApi("/baby", {
                edit: editKey,
                oldReply,
                replace: newReply,
                senderID: uid
            });

            return sendNormal(api, event, data.message);
        }

        /*
         * TEACH MEDIA
         */
        if (args[0] === "teach" && TEACH_TYPES.includes(args[1])) {
            const type = args[1];

            const rest = input
                .replace(new RegExp(`^teach\\s+${type}\\s*`), "")
                .replace(/^-\s*/, "")
                .trim();

            if (!rest) {
                return sendNormal(
                    api,
                    event,
                    `❌ Invalid format! Use: teach ${type} - [Reply1]`
                );
            }

            const data = await callApi(
                `/baby/${type}`,
                {
                    teach: 1,
                    reply: rest,
                    senderID: uid
                },
                false
            );

            return sendNormal(api, event, `✅ ${data.message}`);
        }

        /*
         * TEACH AMAR
         */
        if (args[0] === "teach" && args[1] === "amar") {
            const [left, reply] = splitFirstDash(
                input.replace(/^teach\s+amar\s*/, "")
            );

            if (!left || !reply || reply.length < 2) {
                return sendNormal(
                    api,
                    event,
                    "❌ Invalid format! Use: teach amar [YourMessage] - [reply]"
                );
            }

            const data = await callApi("/baby", {
                teach: left,
                senderID: uid,
                reply,
                key: "intro"
            });

            return sendNormal(
                api,
                event,
                `✅ Intro reply added: ${data.message}`
            );
        }

        /*
         * TEACH REACT
         */
        if (args[0] === "teach" && args[1] === "react") {
            const [left, react] = splitFirstDash(
                input.replace(/^teach\s+react\s*/, "")
            );

            if (!left || !react || react.length < 2) {
                return sendNormal(
                    api,
                    event,
                    "❌ Invalid format! Use: teach react [YourMessage] - ❤️, 😀"
                );
            }

            const data = await callApi("/baby", {
                teach: left,
                react
            });

            return sendNormal(api, event, `✅ Reacts added: ${data.message}`);
        }

        /*
         * NORMAL TEACH
         */
        if (args[0] === "teach") {
            const [left, reply] = splitFirstDash(
                input.replace(/^teach\s*/, "")
            );

            if (!left || !reply || reply.length < 2) {
                return sendNormal(
                    api,
                    event,
                    "❌ Invalid format! Use: teach [YourMessage] - [Reply1], [Reply2]"
                );
            }

            const data = await callApi("/baby", {
                teach: left,
                reply,
                senderID: uid,
                threadID: event.threadID
            });

            const teacherName = await getTeacherName(usersData, uid);

            return sendNormal(
                api,
                event,
                `✅ Replies added: ${data.message}\n👤 Teacher: ${teacherName}\n📚 Total Teachs: ${data.teachs || 0}`
            );
        }

        /*
         * NAME QUESTION
         */
        if (/amar name ki|amr nam ki|amar nam ki|amr name ki|whats my name/.test(input)) {
            const data = await callApi("/baby", {
                text: "amar name ki",
                senderID: uid,
                key: "intro"
            });

            return sendReplyable(
                api,
                event,
                withNotice(data, data.reply || "No response.")
            );
        }

        /*
         * NORMAL AI REPLY
         */
        const data = await callApi("/baby", {
            text: input,
            senderID: uid,
            threadID: event.threadID,
            font: 1
        });

        return sendReplyable(
            api,
            event,
            withNotice(data, data.reply || "No response.")
        );

    } catch (e) {
        console.log("Baby Error:", e);

        return sendNormal(
            api,
            event,
            `Error: ${e.message}`
        );
    }
};

/*
 * ON REPLY
 */
module.exports.onReply = async ({ api, event }) => {
    try {
        if (event.type !== "message_reply") return;

        if (event.attachments?.length) {
            const handled = await sendAttachmentReply(
                api,
                event,
                event.attachments
            );

            if (handled) return;
        }

        const body = event.body?.toLowerCase() || "";

        if (!body.trim()) return;

        const data = await callApi("/baby", {
            text: body,
            senderID: event.senderID,
            threadID: event.threadID,
            font: 1
        });

        return sendReplyable(
            api,
            event,
            withNotice(data, data.reply || "No response.")
        );

    } catch (err) {
        return sendNormal(api, event, `Error: ${err.message}`);
    }
};

/*
 * ON CHAT
 */
module.exports.onChat = async ({ api, event, usersData }) => {
    try {
        const body = event.body
            ? event.body.toLowerCase().trim()
            : "";

        const trigger = triggers.find(
            t => body === t || body.startsWith(`${t} `)
        );

        if (!trigger) return;

        if (event.attachments?.length) {
            const handled = await sendAttachmentReply(
                api,
                event,
                event.attachments
            );

            if (handled) return;
        }

        const arr = body.slice(trigger.length).trim();
        const uid = event.senderID;

        if (!arr) {
            const senderName =
                (await usersData.getName(uid).catch(() => null)) || "User";

            const baseReplies = [
                "তোর তো বিয়ে হয় নাই বেবি পাইলি কই-🤦🏻",
                "পরকিয়া করছোছ নাকি শালা-🥲🤧",
                "তোকে ছাড়া বড় মন খারাপ লাগে 💔",
                "তোরে খুব মিস করছি জানিস? 🥺",
                "আপনার যদি পার্সোনাল বেবি না থাকে তাহলে আমার বসের সাথে প্রেম করুন🌚",
                "ডিসটার্ব করিস না জামাই আদর করতেছে-🌚💋",
                "এত ডাকিস না এমন থাপ্পর দিমু-😾👋🏻",
                "বেবি ডাকিস না 🍼 খাওয়া-😒👍🏻",
                "আমার এডমিনের সাথে প্রেম করলে দশ টাকা দিমু🌚",
                "এভাবে ডাকার কি আছে কি বলবা বলো🙈",
                "কি ডাকোস কেন টাকা শেষ নাকি-🌚🤌🏻",
                "বস ডাক বস😾✌🏻",
                "ঘুমাইতেছিলাম রে ভাই, ডাক দিয়া শান্তি নষ্ট করলি-🥱😡",
                "আমি বট, তোর একা না যে ডাকলেই দৌড়ে আসব-😒💔",
                "আজকে বিরিয়ানি খাওয়াবি? তাহলে রিপ্লাই দিমু-🍗😋",
                "আমার সাথে কথা বলতে হলে আগে একটা চকোলেট দে-🍫😎"
            ];

            const mentionObj = utils.realMention(
                senderName,
                uid,
                baseReplies[Math.floor(Math.random() * baseReplies.length)]
            );

            return sendReplyable(api, event, mentionObj);
        }

        const data = await callApi("/baby", {
            text: arr,
            senderID: uid,
            threadID: event.threadID,
            font: 1
        });

        return sendReplyable(
            api,
            event,
            withNotice(data, data.reply || "No response.")
        );

    } catch (err) {
        console.error("Baby onChat Error:", err);
    }
};
