import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

type Completion = Omit<OpenAI.Chat.ChatCompletionCreateParamsNonStreaming, 'model'>;

export default {
  async complete(options: Completion): Promise<string> {
    const model = process.env.OPENAI_MODEL;
    if (!model) throw new Error('AI model is not configured');
    const result = await client.chat.completions.create({ ...options, model });
    const content = result.choices[0]?.message.content;
    if (!content?.trim()) throw new Error('Empty AI response');
    return content;
  },
};
