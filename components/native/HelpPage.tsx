import { SiteFooter, SiteHeader } from '../site/SiteChrome';
import type { NativeRouteProps } from './registry';
import { faq } from '@/content/help.json';
import HelpSearch from './HelpSearch';
import styles from './Help.module.css';

export default function HelpPage({ config, content, route }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} route={route} />
    <main id="main" className={`inside ${styles.page}`}>
      <div>
        <h1>{content.h1}</h1>
        <p className={styles.intro}>{content.heroText}</p>
      </div>
      <div className={styles.layout}>
        <HelpSearch articles={faq} />
        <aside className={styles.support} aria-label="Contact support">
          <h2>Still stuck?</h2>
          <p>Tell us your browser, file format and what went wrong. Leave out audio files and payment details.</p>
          <a href="mailto:hello@audiobpmcalculator.com">hello@audiobpmcalculator.com</a>
          <hr />
          <a href="/batch/">Open Batch Rename</a>
          <a href="/invoice/">Prepare a studio expense sheet</a>
        </aside>
      </div>
    </main>
    <SiteFooter config={config} />
  </>;
}
