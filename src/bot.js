// The Discord side: slash commands, check-in buttons, daily posts.
import fs from "fs";
import path from "path";
import cron from "node-cron";
import {
  Client, GatewayIntentBits, Events, EmbedBuilder, ActionRowBuilder, ButtonBuilder,
  ButtonStyle, SlashCommandBuilder, PermissionFlagsBits, ChannelType, AttachmentBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle, Routes,
} from "discord.js";
import * as S from "./store.js";

const DASH = (process.env.DASHBOARD_URL || "").replace(/\/$/, "");
const FLAME = 0xff5a1f, GREEN = 0x2ee67a;

export const client = new Client({ intents: [GatewayIntentBits.Guilds] });

// ---------- helpers ----------
const bar = (p) => "▰".repeat(Math.round(p / 10)) + "▱".repeat(10 - Math.round(p / 10));
const who = (i) => S.user(i.user.id, i.member?.displayName || i.user.globalName || i.user.username, i.user.displayAvatarURL({ size: 256, extension: "png" }));
// Without a personal key the button launches the Activity right inside Discord (already logged in).
const dashRow = (label = "Open Kept", key) =>
  key ? (DASH ? new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(`${DASH}/auth/key?k=${key}`) : null)
    : new ButtonBuilder().setCustomId("launch").setLabel(label).setEmoji("🚀").setStyle(ButtonStyle.Primary);
const row = (...b) => new ActionRowBuilder().addComponents(b.filter(Boolean));
async function channel(kind = "channelId") {
  const c = S.data().config;
  const id = c[kind] || c.channelId; // wins/losses fall back to the main channel
  if (!id) return null;
  try { return await client.channels.fetch(id); } catch { return null; }
}
const RES = {
  win: { emoji: "🟢", label: "Win", color: GREEN, ch: "winsChannelId" },
  loss: { emoji: "🔴", label: "Loss", color: 0xff3b5c, ch: "lossesChannelId" },
  be: { emoji: "⚪", label: "Break-even", color: 0x9b9ba6, ch: "breakevenChannelId" },
  none: { emoji: "💤", label: "No trades", color: 0x9b9ba6, ch: null },
};
const resultRow = () => row(
  new ButtonBuilder().setCustomId("r:win").setLabel("Win").setEmoji("🟢").setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId("r:loss").setLabel("Loss").setEmoji("🔴").setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId("r:be").setLabel("Break-even").setEmoji("⚪").setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId("r:none").setLabel("No trades").setEmoji("💤").setStyle(ButtonStyle.Secondary));

const WIN_LINES = ["Green day. Rules followed, money made 💰", "Discipline pays 📈", "That's how it's done 🔥", "Followed the plan, got paid 🧠", "Another one in the bag 💪"];
const LOSS_LINES = ["Red day, but rules > results 🛡️", "Took the L the right way. Back tomorrow 💯", "Losses are tuition. Lesson logged 📓", "Small loss, plan followed. That's a win long term 🧱", "Stopped out, not knocked out 🥊"];
const BE_LINES = ["Scratched it. Capital protected 🛡️", "Flat, but the plan was followed 📏", "No damage done. Patience pays ⏳", "Break-even is a skill too 🧠"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// "P&L: +$598" (or the text they typed, like "+2R", if it isn't a dollar amount).
function pnlLine(pnl, result, trade) {
  if (!pnl) return "";
  const n = S.parsePnl(pnl, result);
  if (n == null) return `P&L: ${pnl}`;
  const $ = (v) => `${v < 0 ? "-" : "+"}$${Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  const a = trade ? S.accts(trade) : 1;
  if (a < 2) return `P&L: ${$(n)}`;
  const u = S.data().users[trade.userId];
  return u?.pnlShow === "one" ? `P&L: ${$(n)} per account · ${a} accounts` : `P&L: ${$(n * a)} · ${a} accounts × ${$(n)}`;
}
// Post a win or loss to the right channel.
const MOODS = { calm: "😎 Calm", neutral: "😐 Neutral", nervous: "😬 Nervous", tilted: "😤 Tilted" };
export async function postResult(uid, result, { title, pnl, grade, mood, rr, side, session, trade, file, buf } = {}) {
  const u = S.data().users[uid];
  const R = RES[result];
  if (!R?.ch) return;
  const ch = await channel(R.ch);
  if (!ch) return;
  const c = S.getCheckin(uid);
  const pct = c?.total ? Math.round((c.done.length / c.total) * 100) : 0;
  const rec = S.record(uid);
  const e = new EmbedBuilder()
    .setColor(R.color)
    .setAuthor({ name: `${u.name} · ${dayLine()}`, iconURL: u.avatar || undefined })
    .setTitle(`${R.emoji} ${R.label.toUpperCase()}${title ? ` · ${title}` : ""}`)
    .setDescription(
      (pnlLine(pnl, result, trade) ? `## ${pnlLine(pnl, result, trade)}\n` : "") +
      `<@${uid}> ${result === "win" ? pick(WIN_LINES) : result === "loss" ? pick(LOSS_LINES) : pick(BE_LINES)}` +
      (side || session || rr || grade || mood ? "\n" + [session ? { asia: "🌏 Asia", london: "💂 London", ny: "🗽 New York" }[session] : "", side ? (side === "long" ? "📈 Long" : "📉 Short") : "", rr ? `R:R **${rr}**` : "", grade ? `Grade **${grade}**` : "", mood ? MOODS[mood] : ""].filter(Boolean).join(" · ") : "") +
      `\n\n${S.offFor(uid, S.today()) ? `🌴 ${S.offFor(uid, S.today())} trade, doesn't count against rules  ·  ` : (c?.total || u.rules.length) ? `Rules: **${c?.done.length || 0}/${c?.total || u.rules.length}** · ${pct}%  ·  ` : ""}🔥 ${S.streak(uid)}-day streak  ·  Round record **${rec.w}W–${rec.l}L**`);
  const msg = { embeds: [e], allowedMentions: { users: [] } };
  if (file && buf) { e.setImage(`attachment://${file}`); msg.files = [new AttachmentBuilder(buf, { name: file })]; }
  if (DASH) msg.components = [row(dashRow())];
  const sent = await ch.send(msg);
  // Remember the post so an edit or delete can replace it.
  if (trade && sent) { trade.msgId = sent.id; trade.chId = ch.id; S.save(); }
}
// Take down a trade's Discord post (used when a trade is edited or deleted).
export async function unpostTrade(t) {
  if (!t?.msgId || !t.chId) return;
  try { const ch = await client.channels.fetch(t.chId); await ch.messages.delete(t.msgId); } catch (e) { console.error("unpost", e.message); }
  t.msgId = t.chId = null;
}
const resultModal = (result) => new ModalBuilder().setCustomId(`m:${result}`).setTitle(result === "win" ? "🟢 Log your win" : "🔴 Log your loss").addComponents(
  new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("title").setLabel("Title").setPlaceholder(result === "win" ? "NQ long" : "ES short").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40)),
  new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("pnl").setLabel("P&L (optional)").setPlaceholder(result === "win" ? "+$450 or +2R" : "-$120 or -1R").setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(20)));

const dayLine = () => `Day ${Math.min(S.dayNum(), S.ensureRound().length)} of ${S.ensureRound().length}`;

// ---------- the personal checklist (only the person sees it) ----------
function checklist(u) {
  const c = S.getCheckin(u.id);
  const done = new Set(c?.done || []);
  const pct = u.rules.length ? Math.round((done.size / u.rules.length) * 100) : 0;
  const embed = new EmbedBuilder()
    .setColor(pct === 100 ? GREEN : FLAME)
    .setAuthor({ name: `${u.name} · ${dayLine()}` })
    .setTitle(pct === 100 ? "💯 Perfect day. Every rule hit." : "Tap each rule you hit today")
    .setDescription(u.rules.map((r, i) => `${done.has(i) ? "✅" : "⬜"}  ${r}`).join("\n"))
    .addFields({ name: "Progress", value: `\`${bar(pct)}\` **${done.size}/${u.rules.length}** · ${pct}%  ·  🔥 ${S.streak(u.id)}-day streak` });
  const btns = u.rules.map((r, i) =>
    new ButtonBuilder().setCustomId(`t:${i}`).setLabel(`${i + 1}. ${r}`.slice(0, 80)).setStyle(done.has(i) ? ButtonStyle.Success : ButtonStyle.Secondary));
  const rows = [];
  for (let i = 0; i < btns.length; i += 5) rows.push(row(...btns.slice(i, i + 5)));
  rows.push(row(new ButtonBuilder().setCustomId("submit").setLabel("Submit check-in").setEmoji("🚀").setStyle(ButtonStyle.Primary), dashRow("Dashboard", u.key)));
  return { embeds: [embed], components: rows };
}

// One check-in post per person per day. It's replaced whenever their score changes,
// so Discord always shows where they're at (partial days too, not just perfect ones).
async function takeDown(c, uid) {
  S.unfeed(`c:${S.today()}:${uid}`); S.unfeed(`p:${S.today()}:${uid}`);
  if (c.pmsg && c.pch) { try { const ch = await client.channels.fetch(c.pch); await ch.messages.delete(c.pmsg); } catch (e) { console.error("checkin unpost", e.message); } }
  c.pmsg = c.pch = null;
}
export async function announce(uid) {
  const u = S.data().users[uid];
  const c = S.getCheckin(uid);
  if (!u || !c) return;
  const pct = c.total ? Math.round((c.done.length / c.total) * 100) : 0;
  if (pct === c.posted) return;
  await takeDown(c, uid);
  if (!c.done.length) { c.posted = -1; S.save(); return; }
  c.posted = pct; S.save();
  S.feed(uid, pct === 100 ? `hit ${c.done.length}/${c.total} · perfect day 🔥` : `checked in ${c.done.length}/${c.total}`, `c:${S.today()}:${uid}`);
  const ch = await channel();
  if (!ch) return;
  const missed = u.rules.filter((_, i) => !c.done.includes(i));
  const e = new EmbedBuilder()
    .setColor(pct === 100 ? GREEN : FLAME)
    .setThumbnail(u.photo && DASH ? `${DASH}/uploads/${u.photo}` : u.avatar)
    .setDescription(
      (pct === 100 ? `💯 <@${uid}> **PERFECT DAY** — all ${c.total} rules hit` : `✅ <@${uid}> checked in **${c.done.length}/${c.total}**`) +
      `\n\`${bar(pct)}\` ${pct}% · 🔥 ${S.streak(uid)}-day streak` +
      (missed.length ? `\nMissed: ${missed.join(", ")}` : ""));
  const sent = await ch.send({ embeds: [e], components: [row(dashRow())], allowedMentions: { users: [] } });
  if (sent) { c.pmsg = sent.id; c.pch = ch.id; S.save(); }
}
// Check-offs save on every tap, so wait until they stop tapping before posting.
// A perfect day posts right away, and so does dropping below perfect.
const pending = new Map();
export function syncCheckin(uid) {
  const c = S.getCheckin(uid); if (!c) return;
  const pct = c.total ? Math.round((c.done.length / c.total) * 100) : 0;
  const pk = S.guildId() + ":" + uid; // the same person can be in more than one server
  clearTimeout(pending.get(pk));
  const run = () => { pending.delete(pk); announce(uid).catch(console.error); };
  if (pct === 100 || c.posted === 100) run(); else pending.set(pk, setTimeout(run, 25000));
}
export const unannounce = syncCheckin;

// A new person opened Kept for the first time.
export async function announceJoin(uid) {
  const u = S.data().users[uid];
  const ch = await channel();
  if (!u || !ch) return;
  S.feed(uid, "joined Kept ✅");
  const e = new EmbedBuilder()
    .setColor(FLAME)
    .setThumbnail(u.avatar || null)
    .setDescription(`🔥 <@${uid}> **just joined Kept.**\nWelcome in. Set your rules, close your ring every day, and let's get it.`);
  await ch.send({ embeds: [e], components: [row(dashRow("Join them"))], allowedMentions: { users: [] } }).catch(() => {});
}

// ---------- scheduled posts ----------
export async function postCheckin() {
  if (S.roundOver()) {
    const r = S.startNewRound();
    const ch0 = await channel();
    ch0?.send({ content: `🏁 **Round ${r.number} starts today.** Streaks reset. Want new rules? Update them in Kept.`, components: [row(dashRow())] });
  }
  if (S.serverOff(S.today())) return; // weekends, market holidays and owner days off: no ping
  const ch = await channel();
  if (!ch) return;
  const ms = S.members().filter((u) => u.rules.length && !S.skipped(u.id, S.today()));
  const e = new EmbedBuilder()
    .setColor(FLAME)
    .setTitle(`🔔 Check-in time · ${dayLine()}`)
    .setDescription("Open Kept, tap the rules you followed today and log your trades. The crew sees it all.\nNo rules yet? Add them when it opens.");
  await ch.send({
    content: ms.map((u) => `<@${u.id}>`).join(" ") || null,
    embeds: [e],
    components: [row(dashRow("Open Kept"), new ButtonBuilder().setCustomId("open").setLabel("Quick check-in here").setEmoji("✅").setStyle(ButtonStyle.Secondary))],
  });
}

export async function postBoard(final = false) {
  if (S.serverOff(S.today())) return;
  const ch = await channel();
  if (!ch) return;
  const t = S.today();
  const ms = S.members().filter((u) => u.rules.length);
  const rows = ms
    .filter((u) => !S.skipped(u.id, t))
    .map((u) => ({ u, p: S.pctFor(u.id, t) ?? -1, c: S.getCheckin(u.id, t) }))
    .sort((a, b) => b.p - a.p || S.streak(b.u.id) - S.streak(a.u.id));
  const medal = ["🥇", "🥈", "🥉"];
  const lines = rows.map(({ u, p, c }, i) =>
    p < 0
      ? `${medal[i] || `**${i + 1}.**`} <@${u.id}> — 👀 no check-in`
      : `${medal[i] || `**${i + 1}.**`} <@${u.id}> \`${bar(p)}\` **${c.done.length}/${c.total}** · 🔥${S.streak(u.id)}${p === 100 ? " 💯" : ""}${c.result ? " " + RES[c.result].emoji : ""}`);
  const e = new EmbedBuilder()
    .setColor(FLAME)
    .setTitle(`📊 Daily board · ${dayLine()}`)
    .setDescription(lines.join("\n") || "Nobody has rules yet. Open Kept and add yours to get on the board.")
    .setFooter({ text: `${rows.filter((r) => r.p === 100).length} perfect · ${rows.filter((r) => r.p >= 0).length}/${rows.length} checked in` });
  const ghosts = rows.filter((r) => r.p < 0).map((r) => `<@${r.u.id}>`);
  await ch.send({
    content: ghosts.length ? `${ghosts.join(" ")} you haven't checked in yet. Clock's ticking ⏰` : null,
    embeds: [e],
    components: [row(dashRow(), new ButtonBuilder().setCustomId("open").setLabel("Quick check-in here").setEmoji("✅").setStyle(ButtonStyle.Secondary))],
  });
  if (final) {
    const lb = S.leaderboard();
    const fe = new EmbedBuilder()
      .setColor(0xffc93c)
      .setTitle(`🏆 Round ${S.ensureRound().number} final results`)
      .setDescription(lb.map((r, i) => `${medal[i] || `**${i + 1}.**`} <@${r.id}> — **${r.avg}%** avg`).join("\n") || "No results.")
      .setFooter({ text: "New round starts tomorrow. Update your rules in Kept." });
    await ch.send({ embeds: [fe], components: [row(dashRow())] });
  }
}

// Each server posts on its own clock (its own times and time zone).
const jobs = new Map();
export function schedule(gid) {
  if (!gid) { for (const g of S.guildIds()) schedule(g); return; }
  (jobs.get(gid) || []).forEach((j) => j.stop());
  S.withGuild(gid, () => {
    const { checkinTime, boardTime, tz } = S.data().config;
    const cronOf = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${m} ${h} * * *`; };
    const run = (fn) => () => S.withGuild(gid, () => fn().catch(console.error));
    jobs.set(gid, [
      cron.schedule(cronOf(checkinTime), run(() => postCheckin()), { timezone: tz }),
      cron.schedule(cronOf(boardTime), run(() => postBoard(S.today() === S.lastOnDay())), { timezone: tz }),
    ]);
    console.log(`[${gid}] check-in ${checkinTime}, board ${boardTime} (${tz})`);
  });
}

// ---------- slash commands ----------
const TZS = [["Eastern (New York)", "America/New_York"], ["Central (Chicago)", "America/Chicago"], ["Mountain (Denver)", "America/Denver"], ["Arizona (Phoenix)", "America/Phoenix"], ["Pacific (Los Angeles)", "America/Los_Angeles"], ["UK (London)", "Europe/London"], ["Central Europe (Berlin)", "Europe/Berlin"], ["Gulf (Dubai)", "Asia/Dubai"], ["India (Kolkata)", "Asia/Kolkata"], ["Australia East (Sydney)", "Australia/Sydney"], ["UTC", "UTC"]];
const timeOpt = (o, n, d) => o.setName(n).setDescription(d + " (24h, like 15:30)");
export const commands = [
  new SlashCommandBuilder().setName("rules").setDescription("Your personal daily rules")
    .addSubcommand((s) => s.setName("add").setDescription("Add a rule").addStringOption((o) => o.setName("rule").setDescription("Like: Journal every trade").setRequired(true).setMaxLength(70)))
    .addSubcommand((s) => s.setName("remove").setDescription("Remove a rule by number").addIntegerOption((o) => o.setName("number").setDescription("Rule number from /rules list").setRequired(true).setMinValue(1)))
    .addSubcommand((s) => s.setName("list").setDescription("See your rules"))
    .addSubcommand((s) => s.setName("clear").setDescription("Delete all your rules")),
  new SlashCommandBuilder().setName("checkin").setDescription("Check off today's rules"),
  new SlashCommandBuilder().setName("proof").setDescription("Post a photo to the proof wall")
    .addAttachmentOption((o) => o.setName("image").setDescription("Trade screenshot, recap, gym pic").setRequired(true))
    .addStringOption((o) => o.setName("caption").setDescription("Short title, like: NQ long").setMaxLength(60))
    .addStringOption((o) => o.setName("result").setDescription("Is this a win or a loss? Posts to that channel").addChoices({ name: "🟢 Win", value: "win" }, { name: "🔴 Loss", value: "loss" })),
  new SlashCommandBuilder().setName("trade").setDescription("Log a win or loss (posts to the wins or losses channel)"),
  new SlashCommandBuilder().setName("board").setDescription("Post today's board now"),
  new SlashCommandBuilder().setName("mylink").setDescription("Get your personal dashboard link"),
  new SlashCommandBuilder().setName("leave").setDescription("Leave the board (your history stays)"),
  new SlashCommandBuilder().setName("setup").setDescription("Admin: set up Kept (run with no options to create everything)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addRoleOption((o) => o.setName("role").setDescription("Who can see Kept (leave empty to keep it private to admins for now)"))
    .addStringOption((o) => o.setName("timezone").setDescription("Your crew's time zone").addChoices(...TZS.map(([name, value]) => ({ name, value }))))
    .addChannelOption((o) => o.setName("channel").setDescription("Use an existing channel for posts instead").addChannelTypes(ChannelType.GuildText))
    .addChannelOption((o) => o.setName("wins_channel").setDescription("Where wins get posted").addChannelTypes(ChannelType.GuildText))
    .addChannelOption((o) => o.setName("losses_channel").setDescription("Where losses get posted").addChannelTypes(ChannelType.GuildText))
    .addChannelOption((o) => o.setName("breakeven_channel").setDescription("Where break-even trades get posted").addChannelTypes(ChannelType.GuildText))
    .addStringOption((o) => timeOpt(o, "checkin_time", "Daily check-in ping"))
    .addStringOption((o) => timeOpt(o, "board_time", "Evening group board")),
  new SlashCommandBuilder().setName("newround").setDescription("Admin: end this round and start a new one today")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
].map((c) => c.toJSON());

const okTime = (t) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t);
const ext = (type) => ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" }[type]);

async function onCommand(i) {
  const u = who(i);
  const eph = (content, extra = {}) => i.reply({ content, ephemeral: true, ...extra });
  switch (i.commandName) {
    case "rules": {
      const sub = i.options.getSubcommand();
      if (sub === "add") {
        if (u.rules.length >= S.MAX_RULES) return eph(`You're at the max of ${S.MAX_RULES} rules.`);
        u.rules.push(i.options.getString("rule").trim()); u.joined = true; S.save();
        return eph(`Added **#${u.rules.length}: ${u.rules.at(-1)}**\n\nYour rules:\n${u.rules.map((r, n) => `${n + 1}. ${r}`).join("\n")}`);
      }
      if (sub === "remove") {
        const n = i.options.getInteger("number");
        if (n > u.rules.length) return eph(`You only have ${u.rules.length} rules.`);
        const [gone] = u.rules.splice(n - 1, 1);
        const c = S.getCheckin(u.id); if (c) S.setCheckin(u.id, c.done.filter((d) => d !== n - 1).map((d) => (d > n - 1 ? d - 1 : d)));
        S.save();
        return eph(`Removed **${gone}**.`);
      }
      if (sub === "clear") { u.rules = []; S.save(); return eph("All your rules are cleared."); }
      return eph(u.rules.length ? `**Your rules**\n${u.rules.map((r, n) => `${n + 1}. ${r}`).join("\n")}` : "No rules yet. Add one with `/rules add`.");
    }
    case "checkin":
      if (!u.rules.length) return eph("Add your rules first with `/rules add`.");
      return i.reply({ ...checklist(u), ephemeral: true });
    case "proof": {
      const a = i.options.getAttachment("image");
      const e = ext(a.contentType?.split(";")[0]);
      if (!e) return eph("That has to be an image (png, jpg, webp or gif).");
      if (a.size > 10 * 1024 * 1024) return eph("Keep it under 10 MB.");
      await i.deferReply();
      const buf = Buffer.from(await (await fetch(a.url)).arrayBuffer());
      const file = `${Date.now()}-${u.id}.${e}`;
      fs.writeFileSync(path.join(S.UPLOADS, file), buf);
      const cap = i.options.getString("caption") || "";
      S.addProof(u.id, file, cap); S.feed(u.id, "posted proof 📸"); u.joined = true; S.save();
      const res = i.options.getString("result");
      if (res) {
        const already = S.getCheckin(u.id)?.result === res; // don't double-count a trade they already logged
        S.setResult(u.id, res, S.getCheckin(u.id)?.pnl, cap || S.getCheckin(u.id)?.note, S.today(), !already);
        await postResult(u.id, res, { title: cap, pnl: S.getCheckin(u.id)?.pnl, file, buf });
        const where = S.data().config[RES[res].ch];
        return i.editReply({ content: `📸 Proof posted${where ? ` in <#${where}>` : ""} as a ${RES[res].emoji} **${RES[res].label}**.` });
      }
      const em = new EmbedBuilder().setColor(FLAME).setDescription(`📸 <@${u.id}> posted proof${cap ? `\n> ${cap}` : ""}`).setImage(`attachment://${file}`);
      return i.editReply({ embeds: [em], files: [new AttachmentBuilder(buf, { name: file })], components: DASH ? [row(dashRow("See the proof wall"))] : [], allowedMentions: { users: [] } });
    }
    case "trade":
      return i.reply({ content: "**Win or loss?**", components: [resultRow()], ephemeral: true });
    case "board":
      await postBoard();
      return eph("Board posted.");
    case "mylink":
      if (!DASH) return eph("The dashboard address isn't set yet. Ask the admin to set DASHBOARD_URL.");
      return eph("Here's your personal link. It logs you in so you can check off rules and post proof from the website. **Don't share it.**", { components: [row(dashRow("Open my dashboard", u.key))] });
    case "leave":
      u.joined = false; S.save();
      return eph("You're off the board. Add a rule with `/rules add` to come back.");
    case "setup": {
      const c = S.data().config;
      const ct = i.options.getString("checkin_time"), bt = i.options.getString("board_time");
      if ((ct && !okTime(ct)) || (bt && !okTime(bt))) return eph("Times need to look like 15:30 (24-hour).");
      const tz = i.options.getString("timezone"), role = i.options.getRole("role");
      const picked = i.options.getChannel("channel");
      if (ct) c.checkinTime = ct;
      if (bt) c.boardTime = bt;
      if (tz) c.tz = tz;
      if (picked) {
        // The original way: point Kept at channels that already exist.
        c.channelId = picked.id;
        const wc = i.options.getChannel("wins_channel"), lc = i.options.getChannel("losses_channel"), bc = i.options.getChannel("breakeven_channel");
        if (wc) c.winsChannelId = wc.id;
        if (lc) c.lossesChannelId = lc.id;
        if (bc) c.breakevenChannelId = bc.id;
        S.save(); schedule(S.guildId());
        return eph(`Set. Posts go to <#${c.channelId}>. Check-in at **${S.fmt12(c.checkinTime)}**, board at **${S.fmt12(c.boardTime)}** (${c.tz}).${c.winsChannelId ? ` Wins → <#${c.winsChannelId}>.` : ""}${c.lossesChannelId ? ` Losses → <#${c.lossesChannelId}>.` : ""}${c.breakevenChannelId ? ` Break-even → <#${c.breakevenChannelId}>.` : ""}`);
      }
      // Already set up: never build a second copy. Only apply the times / time zone / role.
      const existing = c.channelId ? await client.channels.fetch(c.channelId).catch(() => null) : null;
      if (existing) {
        if (role && existing.parent) await existing.parent.permissionOverwrites.edit(role.id, { ViewChannel: true }).catch(() => {});
        S.save(); schedule(S.guildId());
        return eph(`Kept is already set up in <#${c.channelId}>.${role ? ` ${role} can see it now.` : ""} Check-in at **${S.fmt12(c.checkinTime)}**, board at **${S.fmt12(c.boardTime)}** (${c.tz}).`);
      }
      if (c.channelId) {
        // Set up before, but that channel can't be reached right now: don't risk a duplicate.
        S.save(); schedule(S.guildId());
        return eph(`Kept was already set up here, but I can't reach its channel right now. If it was deleted, run \`/setup channel:#a-channel\` to point me at a new one.`);
      }
      await i.deferReply({ ephemeral: true });
      try {
        const made = await buildChannels(i.guild, role);
        Object.assign(c, { channelId: made.board.id, winsChannelId: made.wins.id, lossesChannelId: made.losses.id, breakevenChannelId: made.be.id, name: c.name || i.guild.name });
        S.save(); schedule(S.guildId());
        await postWelcome().catch((e) => console.error("welcome", e.message));
        return i.editReply(`✅ **Kept is set up.**\nI made the **✅│KEPT** category with <#${made.how.id}>, <#${made.board.id}>, <#${made.wins.id}>, <#${made.losses.id}> and <#${made.be.id}>.\n\n` +
          (role ? `${role} can see it.` : "It's **private to admins** for now. When you're ready, run `/setup role:@YourMemberRole` to open it up.") +
          `\nDaily check-in ping at **${S.fmt12(c.checkinTime)}**, board at **${S.fmt12(c.boardTime)}** (${c.tz}). Change these with \`/setup\` or in the site's settings.`);
      } catch (e) {
        console.error("setup", e);
        return i.editReply(`Couldn't create the channels: ${e.message}\nMake sure I have **Manage Channels** and **Manage Roles**, then run \`/setup\` again.`);
      }
    }
    case "newround": {
      const r = S.startNewRound();
      const ch = await channel();
      ch?.send(`🏁 **Round ${r.number} starts today.** Streaks reset. Fresh 30 days.`);
      return eph(`Round ${r.number} started.`);
    }
  }
}

async function onButton(i) {
  const u = who(i);
  if (i.customId === "launch") {
    try { await client.rest.post(Routes.interactionCallback(i.id, i.token), { body: { type: 12 } }); }
    catch (e) { console.error("launch", e.message); await i.reply({ ephemeral: true, content: DASH ? `Open it here (logs you in with Discord): ${DASH}/auth/login${S.guildId() === S.HOME ? "" : "?g=" + S.guildId()}` : "Couldn't open Kept." }).catch(() => {}); }
    return;
  }
  if (i.customId === "open") {
    if (!u.rules.length) return i.reply({ content: "You don't have rules yet. Add them with `/rules add`, then hit Check in again.", ephemeral: true });
    return i.reply({ ...checklist(u), ephemeral: true });
  }
  if (i.customId.startsWith("t:")) {
    const k = Number(i.customId.slice(2));
    const d = new Set(S.getCheckin(u.id)?.done || []);
    d.has(k) ? d.delete(k) : d.add(k);
    S.setCheckin(u.id, [...d]);
    syncCheckin(u.id);
    return i.update(checklist(u));
  }
  if (i.customId.startsWith("r:")) {
    const r = i.customId.slice(2);
    if (r === "win" || r === "loss") return i.showModal(resultModal(r));
    S.setResult(u.id, r);
    S.feed(u.id, r === "be" ? "logged a break-even day ⚪" : "had no trades today 💤");
    await postResult(u.id, r);
    return i.update({ content: `Logged: ${RES[r].emoji} ${RES[r].label}.`, components: [] });
  }
  if (i.customId === "submit") {
    if (!S.getCheckin(u.id)) S.setCheckin(u.id, []);
    await i.update(checklist(u));
    await announce(u.id);
    return i.followUp({ content: "Check-in submitted 🔥 **How did trading go today?** Wins go to the wins channel, losses to the losses channel.", components: [resultRow()], ephemeral: true });
  }
}

client.on(Events.InteractionCreate, (i) => {
  if (i.guildId) S.ensureGuild(i.guildId, i.guild?.name);
  return S.withGuild(i.guildId || S.HOME, () => onInteraction(i));
});
// Check-ins and trades are closed on days off.
const OFF_IDS = /^(open|submit|t:|r:|m:)/;
async function offReply(i) {
  if (!(i.isButton() || i.isModalSubmit() || (i.isChatInputCommand() && ["checkin", "trade"].includes(i.commandName)) || (i.isChatInputCommand() && i.commandName === "proof" && i.options.getString("result")))) return false;
  if ((i.isButton() || i.isModalSubmit()) && !OFF_IDS.test(i.customId)) return false;
  const why = S.offFor(i.user.id, S.today());
  if (!why) return false;
  const msg = why === "Skip day" ? "🌴 You're taking today off. Undo your skip day in Kept to check in." : `🌴 Day off today (${why}). Check-ins and trades open on the next trading day.`;
  if (i.isButton() && i.message?.flags?.has?.(64)) await i.update({ content: msg, embeds: [], components: [] }).catch(() => i.reply({ content: msg, ephemeral: true }));
  else await i.reply({ content: msg, ephemeral: true });
  return true;
}
async function onInteraction(i) {
  try {
    if (await offReply(i)) return;
    if (i.isChatInputCommand()) await onCommand(i);
    else if (i.isButton()) await onButton(i);
    else if (i.isModalSubmit() && i.customId.startsWith("m:")) {
      const u = who(i), r = i.customId.slice(2);
      const pnl = i.fields.getTextInputValue("pnl").trim(), title = i.fields.getTextInputValue("title").trim();
      S.setResult(u.id, r, pnl, title);
      S.feed(u.id, `${r === "win" ? "🟢 WIN" : "🔴 L"} · ${title}${pnl ? " " + pnl : ""}`, `t:${(S.data().trades || []).filter((t) => t.userId === u.id).at(-1)?.id}`);
      await postResult(u.id, r, { title, pnl, trade: (S.data().trades || []).filter((t) => t.userId === u.id).at(-1) });
      const where = S.data().config[RES[r].ch];
      if (i.isFromMessage()) await i.update({ content: `Logged ${RES[r].emoji} **${RES[r].label}**${where ? ` and posted in <#${where}>` : ""}. Got a screenshot? Use \`/proof result:${r}\`.`, components: [] });
      else await i.reply({ content: "Logged.", ephemeral: true });
    }
  } catch (err) {
    console.error(err);
    const msg = { content: "Something went wrong. Try again.", ephemeral: true };
    if (i.deferred || i.replied) i.followUp(msg).catch(() => {}); else i.reply(msg).catch(() => {});
  }
}

client.once(Events.ClientReady, async (c) => {
  console.log(`Logged in as ${c.user.tag}`);
  // Commands are registered per server (instant, and no duplicates in the original server).
  for (const g of c.guilds.cache.values()) {
    S.ensureGuild(g.id, g.name);
    await c.application.commands.set(commands, g.id).catch((e) => console.error("commands", g.id, e.message));
  }
  console.log(`Slash commands registered in ${c.guilds.cache.size} server(s)`);
  for (const g of c.guilds.cache.values()) await S.withGuild(g.id, () => renameToKept(g)).catch((e) => console.error("rename", g.id, e.message));
  S.withGuild(S.HOME, () => S.ensureRound());
  schedule();
});
// Added to a new server: give it commands and its own clock. Its data starts empty.
client.on(Events.GuildCreate, async (g) => {
  S.ensureGuild(g.id, g.name);
  await client.application.commands.set(commands, g.id).catch((e) => console.error("commands", g.id, e.message));
  schedule(g.id);
  console.log(`Joined server ${g.name} (${g.id})`);
});
// Removed from a server: stop its posts but keep its data in case they add it back.
client.on(Events.GuildDelete, (g) => { (jobs.get(g.id) || []).forEach((j) => j.stop()); jobs.delete(g.id); });

// Used by the website when someone posts proof there.
// Owner-only: post the welcome / how-it-works guide (text + 6 images) and pin it.
const WELCOME_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "public", "welcome");
export async function postWelcome() {
  const g = await client.guilds.fetch(S.discordId());
  const chs = await g.channels.fetch();
  const ch = chs.find((c) => c && c.isTextBased?.() && /how-it-works/.test(c.name));
  if (!ch) throw new Error("No how-it-works channel found.");
  const files = (S.guildId() === S.HOME ? [0, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5]).map((i) => new AttachmentBuilder(fs.readFileSync(path.join(WELCOME_DIR, `grind-board-${i}.png`)), { name: `grind-board-${i}.png` }));
  // Remove the bot's earlier welcome posts so it never doubles up.
  try { const old = await ch.messages.fetch({ limit: 50 }); for (const m of old.values()) if (m.author.id === client.user.id) await m.delete().catch(() => {}); } catch {}
  // One embed per slide shows each image full width (a plain gallery crops them).
  // One image per message: Discord shows a single image big, but crops galleries and shrinks embeds.
  const first = await ch.send({ content: "# ✅ Welcome to Kept\nThis is where we hold each other to our trading rules. Every day you check off the rules you followed, log your trades, and the crew sees it all.\n\n**How it works** (takes 30 seconds a day) 👇" });
  for (const f of files) await ch.send({ files: [f] });
  const lines = [
    "## Quick rules",
    "• Your ring = rules followed. **Losses never hurt it.**",
    "• Check in every day. New rounds start every 30 days.",
    "• Wins, losses and break-evens post to their own channels automatically.",
  ];
  const ids = S.data().config;
  if (ids.winsChannelId || ids.lossesChannelId || ids.breakevenChannelId) lines.push(`  ${ids.winsChannelId ? `<#${ids.winsChannelId}>` : ""} ${ids.lossesChannelId ? `<#${ids.lossesChannelId}>` : ""} ${ids.breakevenChannelId ? `<#${ids.breakevenChannelId}>` : ""}`);
  lines.push("", "Questions? Ask in here. Let's get it 💪");
  const msg = { content: lines.join("\n") };
  if (DASH) msg.components = [row(dashRow("Open Kept"))];
  await ch.send(msg);
  let pinned = true;
  try { await first.pin(); } catch { pinned = false; }
  return { channel: ch.name, pinned };
}

// /setup with no channel: build the private category and its channels.
async function buildChannels(guild, role) {
  const me = guild.members.me || (await guild.members.fetchMe());
  if (!me.permissions.has(PermissionFlagsBits.ManageChannels) || !me.permissions.has(PermissionFlagsBits.ManageRoles)) throw new Error("I'm missing Manage Channels or Manage Roles.");
  const P = PermissionFlagsBits;
  // A bot can only grant itself permissions it already has, so keep just those (unless it's an admin).
  const isAdm = me.permissions.has(P.Administrator);
  const want = [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ReadMessageHistory, P.ManageMessages, P.ManageChannels];
  const lacking = [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles].filter((p) => !isAdm && !me.permissions.has(p));
  if (lacking.length) throw new Error(`I'm missing ${lacking.map((p) => String(p).replace(/([a-z])([A-Z])/g, "$1 $2")).join(", ")}.`);
  const bot = { id: me.id, allow: want.filter((p) => isAdm || me.permissions.has(p)) };
  const base = [{ id: guild.roles.everyone.id, deny: [P.ViewChannel] }, bot, ...(role ? [{ id: role.id, allow: [P.ViewChannel] }] : [])];
  const cat = await guild.channels.create({ name: "✅│KEPT", type: ChannelType.GuildCategory, permissionOverwrites: base });
  const mk = (name, extra = []) => guild.channels.create({ name, type: ChannelType.GuildText, parent: cat.id, permissionOverwrites: [...base, ...extra] });
  const how = await mk("📌│how-it-works", [{ id: guild.roles.everyone.id, deny: [P.ViewChannel, P.SendMessages] }, ...(role ? [{ id: role.id, allow: [P.ViewChannel], deny: [P.SendMessages] }] : [])]);
  const board = await mk("✅│kept-board"), wins = await mk("🟢│kept-wins"), losses = await mk("🔴│kept-losses"), be = await mk("⚪│kept-breakeven");
  return { cat, how, board, wins, losses, be };
}

// One time per server: Grind Board became Kept. Rename the bot's own category and channels in place.
// Same channels, same messages, same permissions; only names that still say "grind" change.
export const keptName = (n) => n
  .replace(/🔥(\s*│\s*)GRIND\s*BOARD/i, "✅$1KEPT").replace(/GRIND\s*BOARD/i, "KEPT")
  .replace(/🔥(\s*│\s*)grind-board/i, "✅$1kept-board").replace(/grind-board/i, "kept-board")
  .replace(/grind-(wins|losses|breakeven|be)(?![a-z])/i, "kept-$1");
async function renameToKept(g) {
  // Runs on every start and only touches channels whose names still say "grind" in the bot's own naming
  // (GRIND BOARD, grind-board, grind-wins/losses/breakeven). Already-renamed channels are left alone.
  const all = await g.channels.fetch().catch(() => g.channels.cache);
  let done = 0, failed = 0;
  for (const ch of all.values()) {
    if (!ch || !ch.name) continue;
    const to = keptName(ch.name);
    if (to === ch.name) continue;
    try { await ch.setName(to, "Grind Board is now Kept"); done++; }
    catch (e) { failed++; console.error(`rename failed in ${g.name}: "${ch.name}" ->`, e.message, "(the bot needs the Manage Channels permission on this channel)"); }
  }
  const c = S.data().config; c.keptRenamed = !failed; S.save();
  if (done || failed) console.log(`Kept rename in ${g.name}: ${done} renamed, ${failed} failed`);
}

// Owner-only: delete recent messages in the board, wins and losses channels.
const curGuild = () => client.guilds.fetch(S.discordId());
export async function isOwner(uid) {
  try { const g = await curGuild(); return g.ownerId === uid; } catch { return false; }
}
// Owner, or anyone with Manage Server / Administrator in this server.
const adminCache = new Map();
export async function isAdmin(uid) {
  const k = S.guildId() + ":" + uid, hit = adminCache.get(k);
  if (hit && Date.now() - hit.at < 5 * 60e3) return hit.v;
  let v = false;
  try { const g = await curGuild(); if (g.ownerId === uid) v = true; else { const m = await g.members.fetch(uid); v = m.permissions.has(PermissionFlagsBits.ManageGuild) || m.permissions.has(PermissionFlagsBits.Administrator); } } catch {}
  adminCache.set(k, { v, at: Date.now() });
  return v;
}
export async function clearChannels() {
  const c = S.data().config, out = {};
  for (const id of [...new Set([c.channelId, c.winsChannelId, c.lossesChannelId, c.breakevenChannelId].filter(Boolean))]) {
    let removed = 0, kept = 0;
    try {
      const ch = await client.channels.fetch(id);
      for (let pass = 0; pass < 10; pass++) {
        const msgs = await ch.messages.fetch({ limit: 100 });
        if (!msgs.size) break;
        let did = 0;
        for (const m of msgs.values()) {
          try { await m.delete(); removed++; did++; } catch { kept++; }
        }
        if (!did) break;
      }
      out[ch.name] = { removed, kept };
    } catch (e) { out[id] = { error: e.message }; }
  }
  return out;
}

export async function postProofFromWeb(uid, file, caption) {
  const ch = await channel();
  if (!ch) return;
  const em = new EmbedBuilder().setColor(FLAME).setDescription(`📸 <@${uid}> posted proof on the dashboard${caption ? `\n> ${caption}` : ""}`).setImage(`attachment://${file}`);
  await ch.send({ embeds: [em], files: [new AttachmentBuilder(path.join(S.UPLOADS, file), { name: file })], allowedMentions: { users: [] } });
}
