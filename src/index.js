import { client } from "./bot.js";
import { startServer } from "./server.js";

if (!process.env.DISCORD_TOKEN) {
  console.error("Missing DISCORD_TOKEN. Add it to your environment variables.");
  process.exit(1);
}
startServer();
client.login(process.env.DISCORD_TOKEN);
