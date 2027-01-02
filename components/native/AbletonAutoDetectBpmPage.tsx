import { Copy } from './Copy';
import { Section, Faq } from '../Layout';
import { SiteHeader, SiteFooter } from '../site/SiteChrome';
import { CalculatorLinks } from './CalculatorPage';
import AbletonWarpChecker from './AbletonWarpChecker';
import type { NativeRouteProps } from './registry';
import styles from './AbletonAutoDetectBpmPage.module.css';

const warpMisreadRows = [
  ['Trap / Drill', '70 BPM (0.5×)', '140 BPM', 'Hit *2 in Clip View', 'Click 2× in Batch or Fix 2× in AI Set-Flow'],
  ['Drum & Bass / Jungle', '87 BPM (0.5×)', '174 BPM', 'Hit *2 in Clip View', 'Click 2× in Batch or Fix 2× in AI Set-Flow'],
  ['House / Techno', '64 BPM (0.5×)', '128 BPM', 'Hit *2 in Clip View', 'Click 2× in Batch or Fix 2× in AI Set-Flow'],
  ['Boom Bap / Lo-Fi', '180 BPM (2×)', '90 BPM', 'Hit :2 in Clip View', 'Click ½× in Batch or Fix ½× in AI Set-Flow'],
  ['Loop with reverb tail', '122.4 BPM (drift)', '124 BPM', 'Trim tail, Set 1.1.1 Here', 'Verify duration & edit BPM before ZIP'],
  ['Folder of 20+ mixed loops', 'Mixed 0.5× / 2×', 'Consistent BPM tags', 'Edit one clip at a time', 'Pro ($4.99 once): batch up to 50 loops + CSV'],
];

export default function AbletonAutoDetectBpmPage({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0];
  const secondaryCta = content.ctas?.find((c) => !c.primary && c !== primaryCta) ?? content.ctas?.[1];

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className="inside">
        <Section id="top" title={content.h1} level={1} band>
          <p>
            <Copy text={content.heroText} />
          </p>
          <div className={styles.heroCtas}>
            {primaryCta && (
              <a className="ss-primary" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            )}
            {secondaryCta && (
              <a className="ss-secondary" href={secondaryCta.href}>
                {secondaryCta.label}
              </a>
            )}
          </div>
          <nav className={styles.heroAnchors} aria-label="Jump to section">
            <a href="#warp-checker">Diagnose Seg. BPM</a>
            <a href="#warp-misreads">Common Warp misreads</a>
            <a href="#fix-in-ableton">5-step Ableton fix</a>
            <a href="#which-ableton-guide">Vs. manual bar timing</a>
          </nav>
        </Section>

        <Section id="warp-checker" title="Diagnose an Ableton Seg. BPM reading">
          <AbletonWarpChecker />
        </Section>

        {content.sections.map((s) => (
          <Section key={s.id} id={s.id} title={s.title}>
            {s.id === 'fix-in-ableton' ? (
              <ol className={styles.stepList}>
                {s.body.split('\n').map((step) => (
                  <li key={step}>
                    <Copy text={step} />
                  </li>
                ))}
              </ol>
            ) : (
              <p>
                <Copy text={s.body} />
              </p>
            )}

            {s.id === 'warp-misreads' && (
              <div className={`ss-scroll ${styles.tableWrap}`}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Material / Genre</th>
                      <th scope="col">Auto-Warp Guess</th>
                      <th scope="col">True Tempo</th>
                      <th scope="col">Ableton Fix</th>
                      <th scope="col">LoopBatch Shortcut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warpMisreadRows.map(([material, guess, trueBpm, abletonFix, lbFix]) => (
                      <tr key={material}>
                        <th scope="row">{material}</th>
                        <td>{guess}</td>
                        <td>{trueBpm}</td>
                        <td>{abletonFix}</td>
                        <td>{lbFix}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {s.id === 'loopbatch-offline-workflow' && (
              <>
                <div className={styles.cardGrid}>
                  <article className={styles.infoCard}>
                    <h3>Offline Batch Auto-Detect</h3>
                    <p>
                      Drop WAV, MP3, or M4A loops directly in your browser. Audition waveforms locally, toggle <strong>½×</strong> or <strong>2×</strong>, and export a collision-safe ZIP with zero uploads.
                    </p>
                    <a href="/batch/">Open Batch Rename →</a>
                  </article>
                  <article className={`${styles.infoCard} ${styles.infoCardHighlight}`}>
                    <h3>AI DJ Set-Flow Fix 2×</h3>
                    <p>
                      Flag half-time and double-time tempo outliers across an entire Ableton crate, apply one-click <strong>Fix 2×</strong> corrections, and export a mix-prep checklist.
                    </p>
                    <a href="/batch/#ai-set-flow">Open AI DJ Set-Flow →</a>
                  </article>
                  <article className={styles.infoCard}>
                    <h3>Free vs. Pro ($4.99 once)</h3>
                    <p>
                      Single-loop tools and 3-loop batch ZIP exports (up to 8 MB and 30s each) are free. Upgrade to Pro for <strong>$4.99 once</strong> (no subscription) for 50-loop / 64 MB batches, Key/Camelot tags, and <code>mapping.csv</code>.
                    </p>
                    <a href="/pricing/">Compare Free vs. Pro →</a>
                  </article>
                </div>

                <ul className={styles.quickLinks}>
                  <li>
                    <a href="/">Check a single loop with the Audio BPM Calculator</a>
                  </li>
                  <li>
                    <a href="/bpm-key-detector/">Detect BPM and Camelot key for one loop free</a>
                  </li>
                  <li>
                    <a href="/half-time-double-time-bpm/">Verify half-time and double-time BPM candidates by genre</a>
                  </li>
                  <li>
                    <a href="/ableton-find-bpm-of-clip/">Compare all 4 ways to find the BPM of a clip in Ableton Live</a>
                  </li>
                  <li>
                    <a href="/samples-to-ms/">Convert buffer samples to ms &amp; DAW PDC latency</a>
                  </li>
                </ul>
              </>
            )}

            {s.id === 'which-ableton-guide' && (
              <div className={styles.compareGrid}>
                <article className={`${styles.infoCard} ${styles.infoCardHighlight}`}>
                  <h3>This guide: Auto-Detect &amp; Warp Fixes</h3>
                  <p>
                    Use <strong>/guides/ableton-auto-detect-bpm/</strong> when Ableton Live guesses the wrong BPM on import (0.5× / 2×), when Auto-Warp Long Samples throws off crates, or when you want offline batch BPM detection before dragging files into Live.
                  </p>
                </article>
                <article className={styles.infoCard}>
                  <h3>Companion guide: Manual Bar Timing</h3>
                  <p>
                    Use our manual unwarped guide when a single ambient loop, sample, or tail-heavy clip has no clear transient grid and you need to turn Warp off and compute BPM from exact bar length.
                  </p>
                  <a href="/guides/ableton-original-clip-bpm/">
                    Ableton: Find Original BPM of Any Clip →
                  </a>
                </article>
              </div>
            )}
          </Section>
        ))}

        <CalculatorLinks current={route.path} />

        <Section id="faq" title="Ableton auto-detect BPM FAQ">
          {content.faq && <Faq items={content.faq} />}
          <a href="#top">Back to top</a>
        </Section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
