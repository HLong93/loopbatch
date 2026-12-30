import { languageSwitcherLinks, splitLocalePath } from "@/lib/site-config";
import { Cards, Faq, Footer, Header, HeroTool, Points, Section } from "../Layout";
import { LanguageSwitcher, LocaleHint } from "../site/LanguageSwitcher";
import LocalizedAnalyzer from "./LocalizedAnalyzer";
import type { NativeRouteProps } from "./registry";
import "./localized-home.css";

const copy = {
  es: {
    skip: "Saltar al contenido", menu: "Menú", english: "En inglés", tools: "Herramientas", support: "Ayuda",
    badges: ["Sin subir el audio", "Sin registro para medir", "El original queda intacto"],
    priceNote: "Pago único · 50 loops",
    upcoming: "Pro estará disponible próximamente. Mientras tanto, puedes probar hasta tres loops gratis por lote.",
    key: "Detectar tonalidad y BPM", pricing: "Precios", legal: ["Contacto", "Privacidad", "Condiciones", "Cookies", "Reembolsos"],
  },
  de: {
    skip: "Zum Inhalt", menu: "Menü", english: "Auf Englisch", tools: "Werkzeuge", support: "Hilfe",
    badges: ["Audio bleibt auf dem Gerät", "Messung ohne Anmeldung", "Original bleibt unverändert"],
    priceNote: "Einmalig · 50 Loops",
    upcoming: "Pro ist bald verfügbar. Bis dahin kannst du bis zu drei Loops pro Durchgang kostenlos testen.",
    key: "Tonart und BPM erkennen", pricing: "Preise", legal: ["Kontakt", "Datenschutz", "Nutzungsbedingungen", "Cookies", "Rückerstattung"],
  },
};

export default function LocalizedHomePage({ route, content, config }: NativeRouteProps) {
  const links = languageSwitcherLinks(route.path);
  const lang = splitLocalePath(route.path).locale?.code;
  const [features, steps, pro, faq] = content.sections;
  const offer = pro?.items?.[0];
  const [primary, tap, batch] = content.ctas;
  if ((lang !== "es" && lang !== "de") || content.faq?.length !== 8 || !offer || !faq || !batch) {
    throw new Error(`Incomplete translated home: ${route.path}`);
  }
  const t = copy[lang];
  const salesReady = config.publicSalesAllowed && config.runtimeCapabilityTruth?.authE2E && config.runtimeCapabilityTruth.billingE2E;
  return <>
    <LocaleHint links={links} />
    <a className="skip" href="#main">{t.skip}</a>
    <Header menuLabel={t.menu} brand={
      <a className="brand" id="site-home" href={route.path}><img width={40} height={40} src={config.brandLogo ?? undefined} alt="" />LoopBatch</a>
    } links={[features, steps, faq].map(({ id, title }) => <a key={id} href={`#${id}`}>{title}</a>)}
      actions={<a className="locale-pro-link" href="#pro">Pro · $4.99</a>} />
    <main id="main" className="localized-home">
      <HeroTool id="tool" title={content.h1} intro={content.heroText}>
        <LocalizedAnalyzer lang={lang} choose={primary.label} />
        <ul className="locale-badges">{t.badges.map(badge => <li key={badge}>{badge}</li>)}</ul>
        <nav className="ss-quick-links" aria-label={t.tools}>
          <a href={tap.href} hrefLang="en">{tap.label} <small>({t.english})</small></a>
          <a href="/bpm-key-detector/" hrefLang="en">{t.key} <small>({t.english})</small></a>
        </nav>
      </HeroTool>
      <Section id={features.id} title={features.title}>
        <Cards>{features.items?.map(item => <article className="locale-feature" key={item.title}>
          <h3>{item.title}</h3><p>{item.body}</p>
        </article>)}</Cards>
      </Section>
      <Section id={steps.id} title={steps.title}>
        <Points ordered items={steps.steps!.map(step => ({ text: step.body }))} />
      </Section>
      <Section id={pro.id} title={pro.title}>
        <div className="tiers"><article className="tier-pro locale-pro-card" data-shipsite-paywall="" data-shipsite-offer="pro" data-shipsite-moment="page" data-shipsite-variant="default">
          <div className="locale-pro-copy">
            <h3>{offer.title}</h3>
            <p className="locale-pro-terms"><strong>{offer.body}</strong></p>
            <p className="locale-pro-note">{salesReady ? pro.body : t.upcoming}</p>
          </div>
          <div className="locale-pro-action">
            <div className="locale-pro-price"><span>$4.99</span><small>{t.priceNote}</small></div>
            <a className="ss-primary" href={batch.href} hrefLang="en" data-product="pro" data-shipsite-cta="" data-shipsite-offer="pro" data-shipsite-moment="page" data-shipsite-variant="default">
              {batch.label} ({t.english})
            </a>
          </div>
        </article></div>
      </Section>
      <Section id={faq.id} title={faq.title}>
        <Faq items={content.faq.map(({ question, answer }) => ({ question: <h3>{question}</h3>, answer }))} />
      </Section>
    </main>
    <Footer>
      <strong>LoopBatch</strong>
      <div><strong>{t.tools} · {t.english}</strong>
        <a href={tap.href} hrefLang="en">{tap.label}</a>
        <a href={batch.href} hrefLang="en">{batch.label}</a>
        <a href="/pricing/" hrefLang="en">{t.pricing}</a>
      </div>
      <div><strong>{t.support} · {t.english}</strong>
        {["contact", "privacy", "terms", "cookies", "refund"].map((slug, index) => (
          <a key={slug} href={`/${slug}/`} hrefLang="en">{t.legal[index]}</a>
        ))}
      </div>
      <LanguageSwitcher links={links} />
    </Footer>
  </>;
}
