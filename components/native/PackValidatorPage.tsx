import { Faq, Points, Section } from '../Layout'
import { SiteFooter, SiteHeader } from '../site/SiteChrome'
import type { NativeRouteProps } from './registry'
import PackValidator from './PackValidator'

export default function PackValidatorPage({ config, content, route }: NativeRouteProps) {
  const rules = content.sections[0]
  return <>
    <SiteHeader config={config} route={route} />
    <main id="main" className="inside">
      <Section title={content.h1} level={1} band>
        <p>{content.heroText}</p>
        <PackValidator />
      </Section>
      <Section id={rules.id} title={rules.title}>
        <p>{rules.body}</p>
        {rules.items && <Points items={rules.items.map(item => ({ title: item.title, text: item.body }))} />}
        {content.faq && <Faq items={content.faq} />}
        <p><a href="/sample-name-generator/">Build a sample name</a> · <a href="/audio-batch-splitter/">Plan batch sizes</a> · <a href="/bpm-key-detector/">Check a loop’s BPM and key</a> · <a href="/batch/">Batch rename audio files</a></p>
      </Section>
    </main>
    <SiteFooter config={config} />
  </>
}
