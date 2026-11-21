import { config } from '../../lib/config.ts';
import { AppError } from '../../lib/errors.ts';

export const TARGETS = ['gu', 'hi'] as const;
export type Target = (typeof TARGETS)[number];
const LANG_NAME: Record<Target, string> = { gu: 'Gujarati (ગુજરાતી)', hi: 'Hindi (हिन्दी)' };

// Names repeat a lot ("Milk", "Engine oil"), so remember answers for the life of the process.
const memo = new Map<string, Partial<Record<Target, string>>>();
const MEMO_MAX = 2000;

/** Translate a short product / category / service name with the Claude API. */
export async function translateName(text: string, targets: readonly Target[] = TARGETS): Promise<Partial<Record<Target, string>>> {
  if (!config.anthropicApiKey) throw new AppError(503, 'translate_unavailable', 'Auto-translate is not configured (set ANTHROPIC_API_KEY)');
  const key = `${text.toLowerCase()}|${targets.join(',')}`;
  const hit = memo.get(key);
  if (hit) return hit;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': config.anthropicApiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: config.translateModel,
      max_tokens: 200,
      system: 'You translate names of products, services and categories for an Indian shop, garage or restaurant. Use the everyday word shoppers use in that language (transliterate brand names and words with no common translation). Reply with ONLY a JSON object, no prose.',
      messages: [{ role: 'user', content: `Translate "${text.replace(/"/g, "'")}" into ${targets.map((t) => `${t}: ${LANG_NAME[t]}`).join('; ')}. Reply as {${targets.map((t) => `"${t}":"..."`).join(',')}}.` }],
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => { throw new AppError(502, 'translate_failed', 'Could not reach the translation service'); });
  if (!res.ok) throw new AppError(502, 'translate_failed', `Translation service returned ${res.status}`);

  const body = (await res.json()) as { content?: { type: string; text?: string }[] };
  const raw = body.content?.find((c) => c.type === 'text')?.text ?? '';
  let parsed: Record<string, unknown> = {};
  try { parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch { /* handled below */ }
  const out: Partial<Record<Target, string>> = {};
  for (const t of targets) { const v = parsed[t]; if (typeof v === 'string' && v.trim()) out[t] = v.trim().slice(0, 80); }
  if (!Object.keys(out).length) throw new AppError(502, 'translate_failed', 'The translation service gave no usable answer');

  if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value as string);
  memo.set(key, out);
  return out;
}
