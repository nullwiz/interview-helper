// Streams a reply from whichever model the user picked in the menu. Nothing leaves the browser except the
// request to the endpoint they chose. Settings live in localStorage:
//   provider  'anthropic' (default) or 'openai': any OpenAI-compatible /chat/completions endpoint
//             (OpenAI, OpenRouter, Groq, Together, a local Ollama, LM Studio, vLLM, llama.cpp …)
//   base      base URL for 'openai', e.g. https://api.openai.com/v1 or http://localhost:11434/v1
//   model     model id; empty means the provider's default below
//   key       API key; optional for local servers
const LLM_DEFAULT = { anthropic: 'claude-opus-5-5', openai: 'gpt-5' };
const llmSetting = k => (localStorage.getItem(k) || '').trim();
const llmProvider = () => llmSetting('provider') === 'openai' ? 'openai' : 'anthropic';
const llmBase = () => (llmSetting('base') || 'https://api.openai.com/v1').replace(/\/+$/, '');
const llmModel = () => llmSetting('model') || LLM_DEFAULT[llmProvider()];
// Ready to ask: Anthropic needs a key; an OpenAI-compatible server may be local and keyless.
const llmReady = () => llmProvider() === 'openai' || !!llmSetting('key');

async function streamLLM(system, messages, onText) {
  if (!llmReady()) throw new Error('no API key: add it under "Model" at the bottom of the menu');
  const provider = llmProvider(), model = llmModel(), key = llmSetting('key');
  let res;
  if (provider === 'anthropic') {
    const v5 = /^claude-[a-z]+-5/.test(model);   // effort and server-side fallbacks are Claude 5 features
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
        ...(v5 && { 'anthropic-beta': 'server-side-fallback-2026-07-01' }),
      },
      body: JSON.stringify({
        model, max_tokens: 16000, stream: true, system, messages,
        // Low effort = least thinking before the first word.
        ...(v5 && { output_config: { effort: 'low' }, fallbacks: 'default' }),
      }),
    });
  } else {
    res = await fetch(llmBase() + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key && { authorization: 'Bearer ' + key }) },
      body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: system }, ...messages] }),
    });
  }
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  for (let buf = '';;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (buf + value).split('\n');
    buf = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const ev = JSON.parse(data);
      if (provider === 'anthropic') {
        if (ev.type === 'error') throw new Error(ev.error.message);
        if (ev.type === 'message_delta' && ev.delta.stop_reason === 'refusal') throw new Error('request was declined');
        if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') onText(text += ev.delta.text);
      } else {
        if (ev.error) throw new Error(ev.error.message || JSON.stringify(ev.error));
        const piece = ev.choices?.[0]?.delta?.content;
        if (piece) onText(text += piece);
      }
    }
  }
  if (!text) throw new Error('empty response');
  return text;
}
