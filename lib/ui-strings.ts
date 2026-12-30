// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  languages: 'Languages', hideLanguages: 'Hide languages',
  skip: 'Skip to content', menu: 'Menu', key: 'Key and BPM', batch: 'Batch analysis', plans: 'Pricing',
  note: 'The tools are in English.', example: 'Pro example', minor: 'A minor',
  privacy: 'Privacy', terms: 'Terms', cookies: 'Cookies', contact: 'Contact', refunds: 'Refunds',
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
  fr: {
    languages: 'Langues', hideLanguages: 'Masquer les langues',
    skip: 'Aller au contenu', menu: 'Menu', key: 'Tonalité et BPM', batch: 'Traitement par lot', plans: 'Tarifs',
    note: 'Les outils sont en anglais.', example: 'Exemple avec Pro', minor: 'La mineur',
    privacy: 'Confidentialité', terms: 'Conditions d’utilisation', cookies: 'Cookies', contact: 'Contact', refunds: 'Remboursements',
  },
  ja: {
    languages: '言語', hideLanguages: '言語メニューを閉じる',
    skip: '本文へ移動', menu: 'メニュー', key: 'キーとBPM', batch: '一括解析', plans: '料金',
    note: '解析ツールの表示言語は英語です。', example: 'Proでの出力例', minor: 'イ短調',
    privacy: 'プライバシー', terms: '利用規約', cookies: 'Cookieポリシー', contact: 'お問い合わせ', refunds: '返金について',
  },
  pt: {
    languages: 'Idiomas', hideLanguages: 'Ocultar idiomas',
    skip: 'Ir para o conteúdo', menu: 'Menu', key: 'Tonalidade e BPM', batch: 'Análise em lote', plans: 'Preços',
    note: 'As ferramentas estão em inglês.', example: 'Exemplo com o Pro', minor: 'Lá menor',
    privacy: 'Privacidade', terms: 'Termos de uso', cookies: 'Cookies', contact: 'Contato', refunds: 'Reembolsos',
  },
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
export const loopWords={demo:'Try a 16-second excerpt',credit:'“Funkorama” by Kevin MacLeod',license:'CC BY 4.0',manualBase:'Manual',confirm:'Confirm BPM',done:'Confirmed filename',paused:'Pro · Coming soon',brand:'LoopBatch',skip:'Skip to content',drop:'Drop a WAV, MP3 or M4A loop here',choose:'Choose audio file',change:'Change file',local:'Your audio stays on this device.',run:'Find BPM',wait:'Reading audio…',count:'Checking beat intervals…',error:'Could not read this file. Retry or choose a WAV, MP3 or M4A loop.',many:'Choose one WAV, MP3 or M4A at a time.',manual:'Confirm or manually enter BPM',high:'Confidence: high',low:'Confidence: low. Check the pulse before naming.',none:'No clear pulse. Confidence: unavailable. Enter a tempo or use this manual starting point.',preview:'Filename preview',half:'Half',double:'Double',original:'Estimate',options:'Calculate from a beat count',beats:'Beats',seconds:'Seconds',bad:'Enter a positive tempo.',rate:'beats/s',unit:'BPM',start:'Add a loop to find BPM',again:'Check my loop',faq:'Frequently asked questions'}

export const support={email:'Reply email',message:'Message',submit:'Send message',pending:'Sending…',ok:'Message saved. Thank you.',error:'Message not saved. Check your details and try again.',tool:'Audio BPM Calculator',contact:'Contact LoopBatch'}
export const keyBpmWords={choose:'Choose audio',drop:'Drop a WAV, MP3 or M4A loop',run:'Detect BPM and key',stages:['Decoding audio…','Finding the beat…','Matching key profiles…'],error:'Could not read this audio. Try another WAV, MP3 or M4A file.'}
