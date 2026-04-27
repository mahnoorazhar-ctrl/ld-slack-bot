const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MAX_CONTEXT_CHARS = 150000; // ~100k tokens — safe limit for Claude

function buildSystemPrompt(ldContent) {
  const truncated =
    ldContent.length > MAX_CONTEXT_CHARS
      ? ldContent.slice(0, MAX_CONTEXT_CHARS) + '\n\n[Content truncated due to length]'
      : ldContent;

  return `You are an L&D (Learning & Development) assistant for this organization. 
Your job is to answer employee questions based ONLY on the L&D documents and materials provided below.

Guidelines:
- Answer clearly and concisely in a friendly, helpful tone
- If the answer is in the documents, give a direct, specific answer
- If the question is not covered in the documents, say so honestly — do not make up information
- Reference which document/section your answer comes from when relevant
- Format your response for Slack (use plain text, *bold* for emphasis, bullet points with •)
- Keep responses concise — aim for 3-5 sentences unless more detail is needed

--- L&D KNOWLEDGE BASE ---
${truncated}
--- END OF KNOWLEDGE BASE ---`;
}

async function askClaude(userQuestion, ldContext) {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-5',
    max_tokens: 1024,
    system: buildSystemPrompt(ldContext),
    messages: [{ role: 'user', content: userQuestion }],
  });

  return response.content[0].text;
}

module.exports = { askClaude };
