import { languageSwitcherLinks } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { Footer, Header, inline, Points, Section } from "../Layout";
import { LanguageBar } from "../site/LanguageBar";
import { ProducerActions } from "./ProducerActions";
import type { NativeRouteProps } from "./registry";
import "./producer.css";

// An illustrative file, not an input, a playback control or a measured result.
function FilenameExample({ example, minor }: { example: string; minor: string }) {
  const beats = [45, 34, 40, 29, 46, 31, 39, 25];
  const envelope = [.25, 1, .78, .85, .61, .72, .48, .43, .37, .24, .16, .08];
  const bars = beats.flatMap(peak => envelope.map(level => Math.round(peak * level)));
  return (
    <figure className="producer-example">
      <figcaption>{example} <code>Bass.wav</code></figcaption>
      <svg aria-hidden="true" viewBox="0 0 480 100" fill="none">
        <path stroke="var(--line-control)" d="M0 50H480 M120 0V100 M240 0V100 M360 0V100" />
        <path stroke="var(--accent)" strokeWidth="3" strokeLinecap="round"
          d={bars.map((height, i) => `M${i * 5 + 2} ${50 - height}v${height * 2}`).join("")} />
      </svg>
      <div><strong>124 BPM</strong><span>{minor} · Camelot 8A</span></div>
      <code>Bass_<b>124BPM</b>_8A_Am.wav</code>
    </figure>
  );
}

export default function ProducerPage({ config, content, route }: NativeRouteProps) {
  const links = languageSwitcherLinks(route.path);
  const t = uiStringsFor(links.find(link => link.current)?.code ?? config.language);
  return (
    <>
      <a href="#main" className="skip">{t.skip}</a>
      <Header menuLabel={t.menu}
        brand={<a className="brand" href={route.path}><img width={28} height={28} src={config.brandLogo!} alt="" />{config.brandName}</a>}
        links={[
          <a key="key" hrefLang="en" href="/bpm-key-detector/">{t.key}</a>,
          <a key="batch" hrefLang="en" href="/batch/">{t.batch}</a>,
          <a key="plans" hrefLang="en" href="/pricing/">{t.plans}</a>,
        ]}
      />
      <LanguageBar links={links} />
      <main id="main" className="inside producer">
        <section className="producer-intro" aria-labelledby="producer-title">
          <div>
            <h1 id="producer-title">{content.h1}</h1>
            <p>{content.heroText}</p>
            <ProducerActions ctas={content.ctas} />
            <small>{t.note}</small>
          </div>
          <FilenameExample example={t.example} minor={t.minor} />
        </section>
        {content.sections.map(section => (
          <Section key={section.id} id={section.id} title={section.title}>
            {section.steps && <Points ordered items={section.steps.map(step => ({ title: step.title, text: step.body }))} />}
            <p>{inline(section.body)}</p>
          </Section>
        ))}
      </main>
      <Footer className="producer-footer">
        <strong>{config.brandName}</strong>
        <a hrefLang="en" href="/privacy/">{t.privacy}</a>
        <a hrefLang="en" href="/terms/">{t.terms}</a>
        <a hrefLang="en" href="/cookies/">{t.cookies}</a>
        <a hrefLang="en" href="/refund/">{t.refunds}</a>
        <a hrefLang="en" href="/contact/">{t.contact}</a>
      </Footer>
    </>
  );
}
