import { SiteFooter, SiteHeader } from '../site/SiteChrome';
import type { NativeRouteProps } from './registry';
import ExpenseSheet from './ExpenseSheet';
import styles from './Invoice.module.css';

export default function InvoicePage({ config, content, route }: NativeRouteProps) {
  return <>
    <SiteHeader config={config} route={route} />
    <main id="main" className={`inside ${styles.page}`}>
      <div className={styles.intro}>
        <h1>{content.h1}</h1>
        <p>{content.heroText}</p>
      </div>
      <ExpenseSheet />
      <p className={styles.help}>Missing your receipt? <a href="/help/#pro-access">Check Pro access</a> or <a href="/contact/">contact support</a>.</p>
    </main>
    <SiteFooter config={config} />
  </>;
}
