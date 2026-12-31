/**
 * Pure AI translation helpers: language detection, prompt construction,
 * target resolution, and translation history sanitization.
 * Reuses the app's existing generic OpenAI-compatible `/api/ai/chat` backend.
 */

export type TranslateLangCode =
  | 'auto'
  | 'zh-CN'
  | 'en'
  | 'ja'
  | 'ko'
  | 'fr'
  | 'de'
  | 'es'
  | 'ru'
  | 'zh-TW';

export type TranslateStyle = 'natural' | 'concise' | 'formal' | 'explain';

export interface TranslateLanguageOption {
  code: TranslateLangCode;
  label: string;
  englishName: string;
}

export interface TranslationRecord {
  id: string;
  sourceText: string;
  translatedText: string;
  sourceLang: TranslateLangCode;
  targetLang: TranslateLangCode;
  style: TranslateStyle;
  createdAt: number;
}

export const TRANSLATE_LANGUAGES: TranslateLanguageOption[] = [
  { code: 'auto', label: '自动检测', englishName: 'Auto Detect' },
  { code: 'zh-CN', label: '简体中文', englishName: 'Simplified Chinese' },
  { code: 'en', label: '英语', englishName: 'English' },
  { code: 'ja', label: '日语', englishName: 'Japanese' },
  { code: 'ko', label: '韩语', englishName: 'Korean' },
  { code: 'fr', label: '法语', englishName: 'French' },
  { code: 'de', label: '德语', englishName: 'German' },
  { code: 'es', label: '西班牙语', englishName: 'Spanish' },
  { code: 'ru', label: '俄语', englishName: 'Russian' },
  { code: 'zh-TW', label: '繁体中文', englishName: 'Traditional Chinese' },
];

export const TRANSLATE_STYLES: { id: TranslateStyle; label: string }[] = [
  { id: 'natural', label: '自然流畅' },
  { id: 'concise', label: '简洁直译' },
  { id: 'formal', label: '正式商务' },
  { id: 'explain', label: '双语与要点' },
];

export const MAX_TRANSLATE_HISTORY = 30;

export function getLanguageOption(code: TranslateLangCode): TranslateLanguageOption {
  return TRANSLATE_LANGUAGES.find((l) => l.code === code) ?? TRANSLATE_LANGUAGES[0];
}

export function detectIsMostlyChinese(text: string): boolean {
  const sample = text.trim();
  if (!sample) return false;
  const cjkMatches = sample.match(/[\u4e00-\u9fff]/g) ?? [];
  const latinMatches = sample.match(/[A-Za-z]/g) ?? [];
  if (cjkMatches.length === 0) return false;
  if (latinMatches.length === 0) return true;
  return cjkMatches.length * 2 >= latinMatches.length;
}

export function resolveEffectiveTargetLang(
  text: string,
  sourceLang: TranslateLangCode,
  targetLang: TranslateLangCode
): Exclude<TranslateLangCode, 'auto'> {
  if (targetLang !== 'auto') return targetLang;
  if (sourceLang === 'zh-CN' || sourceLang === 'zh-TW') return 'en';
  if (sourceLang !== 'auto') return 'zh-CN';
  return detectIsMostlyChinese(text) ? 'en' : 'zh-CN';
}

export function buildTranslatePrompts(
  text: string,
  sourceLang: TranslateLangCode,
  targetLang: TranslateLangCode,
  style: TranslateStyle
): {
  effectiveTarget: Exclude<TranslateLangCode, 'auto'>;
  systemInstruction: string;
  userPrompt: string;
} {
  const effectiveTarget = resolveEffectiveTargetLang(text, sourceLang, targetLang);
  const sourceOption = getLanguageOption(sourceLang);
  const targetOption = getLanguageOption(effectiveTarget);

  const styleGuide =
    style === 'concise'
      ? 'Use concise, faithful literal translation.'
      : style === 'formal'
      ? 'Use polished, formal business/professional register.'
      : style === 'explain'
      ? 'Provide the accurate translation first, then briefly list 1–3 key vocabulary or nuance notes in Simplified Chinese.'
      : 'Use natural, idiomatic phrasing matching the context.';

  const systemInstruction =
    style === 'explain'
      ? `You are a professional translator. Translate the user's text into ${targetOption.englishName}. ${styleGuide} Preserve Markdown formatting, inline code, URLs, and line breaks.`
      : `You are a professional translator. Output ONLY the translated text in ${targetOption.englishName} with no preamble, quotes, or commentary. ${styleGuide} Preserve Markdown formatting, inline code, URLs, and line breaks.`;

  const sourceHint =
    sourceLang === 'auto'
      ? `Translate the following text into ${targetOption.englishName}:`
      : `Translate the following ${sourceOption.englishName} text into ${targetOption.englishName}:`;

  return {
    effectiveTarget,
    systemInstruction,
    userPrompt: `${sourceHint}\n\n${text.trim()}`,
  };
}

export function sanitizeTranslationHistory(raw: unknown): TranslationRecord[] {
  if (!Array.isArray(raw)) return [];
  const validLangs = new Set(TRANSLATE_LANGUAGES.map((l) => l.code));
  const out: TranslationRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.sourceText !== 'string' || !obj.sourceText.trim()) continue;
    if (typeof obj.translatedText !== 'string' || !obj.translatedText.trim()) continue;
    const sourceLang: TranslateLangCode =
      typeof obj.sourceLang === 'string' && validLangs.has(obj.sourceLang as TranslateLangCode)
        ? (obj.sourceLang as TranslateLangCode)
        : 'auto';
    const targetLang: TranslateLangCode =
      typeof obj.targetLang === 'string' && validLangs.has(obj.targetLang as TranslateLangCode)
        ? (obj.targetLang as TranslateLangCode)
        : 'auto';
    const style: TranslateStyle =
      obj.style === 'natural' ||
      obj.style === 'concise' ||
      obj.style === 'formal' ||
      obj.style === 'explain'
        ? obj.style
        : 'natural';
    out.push({
      id: obj.id,
      sourceText: obj.sourceText.slice(0, 6000),
      translatedText: obj.translatedText.slice(0, 12000),
      sourceLang,
      targetLang,
      style,
      createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now(),
    });
    if (out.length >= MAX_TRANSLATE_HISTORY) break;
  }
  return out;
}
