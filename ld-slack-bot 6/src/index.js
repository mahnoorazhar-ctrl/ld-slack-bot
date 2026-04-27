const { App } = require('@slack/bolt');
const { loadAllDocuments } = require('./documentLoader');
const { askClaude } = require('./claudeClient');

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: true,
  appToken: process.env.SLACK_APP_TOKEN,
});

// Cache for L&D documents (refreshed periodically)
let ldContext = '';
let lastRefreshed = null;
const REFRESH_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

async function getContext() {
  const now = Date.now();
  if (!lastRefreshed || now - lastRefreshed > REFRESH_INTERVAL_MS) {
    console.log('🔄 Refreshing L&D document library...');
    ldContext = await loadAllDocuments();
    lastRefreshed = now;
    console.log(`✅ Loaded ${ldContext.length} characters of L&D content`);
  }
  return ldContext;
}

// Handle DMs sent to the bot
app.message(async ({ message, say }) => {
  // Ignore bot messages
  if (message.bot_id) return;
  if (message.subtype) return;

  const userQuestion = message.text?.trim();
  if (!userQuestion) return;

  try {
    // Show typing indicator
    await say({ text: '⏳ Looking that up for you...' });

    const context = await getContext();
    const answer = await askClaude(userQuestion, context);

    await say({ text: answer });
  } catch (err) {
    console.error('Error handling message:', err);
    await say({
      text: "Sorry, I ran into an issue answering your question. Please try again in a moment.",
    });
  }
});

// Slash command to force-refresh the document library
app.command('/refresh-ld', async ({ ack, respond }) => {
  await ack();
  lastRefreshed = null; // force refresh
  const context = await getContext();
  await respond(`✅ L&D library refreshed! Loaded ${context.length} characters of content.`);
});

(async () => {
  await app.start();
  console.log('⚡ L&D Slack Bot is running!');
  // Pre-load documents on startup
  await getContext();
})();
