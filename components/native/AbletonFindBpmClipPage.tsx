import { Faq } from '../Layout';
import { SiteFooter, SiteHeader } from '../site/SiteChrome';
import { CalculatorLinks } from './CalculatorPage';
import { Copy } from './Copy';
import EmailReportCard from './EmailReportCard';
import AbletonClipFinderWorkbench from './AbletonClipFinderWorkbench';
import type { NativeRouteProps } from './registry';
import styles from './AbletonFindBpmClipPage.module.css';

const WORKFLOW_ROWS = [
  [
    'Best for',
    'Clean 4–8 bar drum loops already inside Live',
    'Loops with reverb tails, silence, or pads',
    'Live instruments, acapellas, or ear checks',
    'Any single clip or 10–50 sample folder before importing',
  ],
  [
    'Half / double-time check',
    'Manual (:2 and *2 buttons in Clip View)',
    'Manual (divide or multiply by 2)',
    'Depends on how you tap the snare',
    'Automatic candidate view + one-click ½× / 2× & Fix 2×',
  ],
  [
    'Reverb tail & silence safety',
    'Auto-Warp can drift off integer BPM',
    'Exact once trimmed to bar downbeat',
    'Immune if you tap steady bars',
    'Waveform audition + manual BPM override before ZIP',
  ],
  [
    'Speed for 30+ clips',
    'Slow — inspect Seg. BPM clip by clip',
    'Very slow — duplicate & measure each file',
    'Slow — one playback pass per clip',
    'Fast — 3 loops free, or up to 50 loops ($4.99 once)',
  ],
  [
    'Renames WAV/MP3 on disk?',
    'No (edits Live .asd metadata only)',
    'No (math stays in your head or notes)',
    'No (manual file renaming needed)',
    'Yes — collision-safe byte-identical ZIP + mapping.csv',
  ],
  [
    'Audio leaves your device?',
    'No (local DAW)',
    'No (local DAW)',
    'No (browser-local)',
    'No — 100% browser-local decoding, zero uploads',
  ],
] as const;

const CHEAT_SHEET_CARDS = [
  {
    badge: 'SEG. BPM vs SET TEMPO',
    title: 'Seg. BPM is the clip’s source speed — not your project tempo',
    body: 'When Warp is ON, Ableton stretches the clip to match the Set tempo in the top-left transport. Seg. BPM displays Live’s estimate of the original unstretched audio between Warp Markers.',
  },
  {
    badge: ':2 / *2 OCTAVE BUTTONS',
    title: 'Fix half-time and double-time guesses in one click',
    body: 'Trap and DnB loops often auto-warp at 70 or 87 BPM instead of 140 or 174 BPM. Press *2 in Clip View to double Seg. BPM cleanly, or :2 when busy hi-hats trick Live into double-time.',
  },
  {
    badge: 'SET 1.1.1 HERE',
    title: 'Anchor beat 1 before warping intros or pickups',
    body: 'If a clip begins with silence or an upbeat pickup, zoom to the first real kick, right-click its transient marker, choose Set 1.1.1 Here, and select Warp From Here (Straight) for electronic grids.',
  },
  {
    badge: 'WARP MODE MATRIX',
    title: 'Pick Beats for drums, Complex / Complex Pro for mixes',
    body: 'Keep Warp Mode on Beats (Preserve Transients) for percussion and top loops. Switch to Complex or Complex Pro for chord pads, vocals, and full bounces to avoid transient flamming.',
  },
] as const;

export default function AbletonFindBpmClipPage({ config, content, route }: NativeRouteProps) {
  const primaryCta = content.ctas?.find((c) => c.primary) ?? content.ctas?.[0];
  const secondaryCta = content.ctas?.find((c) => !c.primary && c !== primaryCta) ?? content.ctas?.[1];

  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main" className={styles.page}>
        <article className={styles.article}>
          <header id="top" className={styles.hero}>
            <span className={styles.heroKicker}>Ableton Live · Interactive Cheat Sheet</span>
            <h1>{content.h1}</h1>
            <p className={styles.heroLead}>
              <Copy text={content.heroText} />
            </p>
            <div className={styles.heroActions}>
              {primaryCta && (
                <a className="ss-primary" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              )}
              {secondaryCta && (
                <a className={styles.ctaSecondary} href={secondaryCta.href}>
                  {secondaryCta.label}
                </a>
              )}
            </div>
            <nav className={styles.heroAnchors} aria-label="Jump to section">
              <a href="#clip-workbench">Interactive BPM Calculator</a>
              <a href="#methods-compared">4 Methods Compared</a>
              <a href="#clip-view-cheat-sheet">Clip View Cheat Sheet</a>
              <a href="#step-by-step-fast-check">60-Second Check</a>
              <a href="#local-batch-handoff">Batch Rename ($4.99 Pro)</a>
              <a href="#faq">FAQ</a>
            </nav>
          </header>

          <section id="clip-workbench" className={styles.section} aria-labelledby="clip-workbench-title">
            <h2 id="clip-workbench-title">Find an Ableton clip’s BPM or pick the right method</h2>
            <AbletonClipFinderWorkbench />
          </section>

          {content.sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className={styles.section}
              aria-labelledby={`${section.id}-title`}
            >
              <h2 id={`${section.id}-title`}>{section.title}</h2>
              <p>
                <Copy text={section.body} />
              </p>

              {section.id === 'step-by-step-fast-check' && section.steps && (
                <ol className={styles.stepsGrid}>
                  {section.steps.map((step, index) => (
                    <li key={step.title} className={styles.stepRow}>
                      <span className={styles.stepNum}>0{index + 1}</span>
                      <div className={styles.stepContent}>
                        <h3>{step.title}</h3>
                        <p className={styles.stepBody}>
                          <Copy text={step.body} />
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              {section.id === 'methods-compared' && (
                <div className={styles.tableWrap}>
                  <table className={styles.table} aria-labelledby={`${section.id}-title`}>
                    <thead>
                      <tr>
                        <th scope="col">Criteria</th>
                        <th scope="col">1. Clip View Seg. BPM</th>
                        <th scope="col">2. Warp OFF Bar Math</th>
                        <th scope="col">3. Tap Tempo Ear Check</th>
                        <th scope="col">4. LoopBatch Local Batch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {WORKFLOW_ROWS.map(([label, m1, m2, m3, m4]) => (
                        <tr key={label}>
                          <th scope="row">{label}</th>
                          <td>{m1}</td>
                          <td>{m2}</td>
                          <td>{m3}</td>
                          <td>{m4}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {section.id === 'clip-view-cheat-sheet' && (
                <div className={styles.cheatGrid}>
                  {CHEAT_SHEET_CARDS.map((card) => (
                    <article key={card.badge} className={styles.cheatCard}>
                      <span className={styles.cheatBadge}>{card.badge}</span>
                      <h3>{card.title}</h3>
                      <p>{card.body}</p>
                    </article>
                  ))}
                </div>
              )}

              {section.id === 'local-batch-handoff' && (
                <div className={styles.handoffBand}>
                  <aside className={styles.proCard} aria-label="LoopBatch zero-upload batch rename and Pro offer">
                    <span className={styles.proEyebrow}>ZERO-UPLOAD LOCAL BATCH · NO SUBSCRIPTION</span>
                    <h3>Tag 50 Ableton clips at once before they hit your Live Browser</h3>
                    <p>
                      Detect BPM locally in your browser, fix half/double-time outliers with one click (or run{' '}
                      <a href="/batch/#ai-set-flow">AI DJ Set-Flow Fix 2×</a>), and download byte-identical renamed copies in a collision-safe ZIP.
                    </p>
                    <div className={styles.proCompareMini}>
                      <div>
                        <strong>Free · $0</strong>
                        <span>
                          Single-loop BPM &amp; Key tools + up to 3 loops per batch ZIP (≤ 8 MB &amp; 30s each, BPM-only).
                        </span>
                      </div>
                      <div>
                        <strong>Pro · $4.99 once</strong>
                        <span>
                          Up to 50 loops &amp; 64 MB per batch, editable BPM + Key + Camelot tags, and{' '}
                          <code>mapping.csv</code>.
                        </span>
                      </div>
                    </div>
                    <div className={styles.proSpecimen}>
                      <span className={styles.proSpecimenLabel}>Sample Pro output inside LoopBatch-Pro.zip</span>
                      <code>
                        ableton_top_loop<span className={styles.tokBpm}>_124BPM</span>
                        <span className={styles.tokKey}>_8A_Am</span>.wav +{' '}
                        <span className={styles.tokCsv}>mapping.csv</span>
                      </code>
                    </div>
                    <div className={styles.proActions}>
                      <a className="ss-primary" href="/batch/#pro">
                        Unlock 50-Loop Pro — $4.99 once
                      </a>
                      <a className={styles.secondaryAction} href="/batch/">
                        Try 3 loops free first
                      </a>
                    </div>
                    <p className={styles.proFootnote}>
                      One-time $4.99 payment · Audio never leaves your device ·{' '}
                      <a href="/pricing/">Compare Free vs. Pro</a> or{' '}
                      <a href="/bpm-key-detector/">check 1 loop BPM &amp; Key free</a>.
                    </p>
                  </aside>

                  <div className={styles.emailWrap}>
                    <EmailReportCard sourcePath="/ableton-find-bpm-of-clip/" cheatSheetMode />
                  </div>
                </div>
              )}

              {section.id === 'ableton-guide-map' && (
                <div className={styles.guideGrid}>
                  <article className={`${styles.guideCard} ${styles.guideCardActive}`}>
                    <span className={styles.guideTag}>YOU ARE HERE</span>
                    <h3>Find BPM of Clip (4 Methods &amp; Cheat Sheet)</h3>
                    <p>
                      Compare all four Ableton clip BPM workflows, calculate tempo with reverb-tail correction, and batch-tag folders offline before importing into Live.
                    </p>
                  </article>
                  <article className={styles.guideCard}>
                    <span className={styles.guideTag}>WARP TROUBLESHOOTING</span>
                    <h3>Ableton Auto-Detect BPM &amp; Warp Fixes</h3>
                    <p>
                      Diagnose why Auto-Warp Long Samples locked onto 0.5× or 2× tempo and run the interactive Seg. BPM octave checker.
                    </p>
                    <a href="/guides/ableton-auto-detect-bpm/">Open Auto-Detect BPM Guide →</a>
                  </article>
                  <article className={styles.guideCard}>
                    <span className={styles.guideTag}>MANUAL UNWARPED MATH</span>
                    <h3>Find Original BPM of Any Audio Clip</h3>
                    <p>
                      Step-by-step unwarped 4-bar and 8-bar measurement walkthrough with worked timing tables for tail-heavy or transient-free clips.
                    </p>
                    <a href="/guides/ableton-original-clip-bpm/">Open Original Clip BPM Guide →</a>
                  </article>
                </div>
              )}
            </section>
          ))}

          <section id="faq" className={styles.section} aria-labelledby="faq-title">
            <h2 id="faq-title">Ableton find BPM of clip FAQ</h2>
            {content.faq && <Faq items={content.faq} />}
            <nav className={styles.relatedNav} aria-label="Related Ableton and BPM tools">
              <a href="/">Audio BPM Calculator (Free)</a>
              <a href="/bpm-key-detector/">BPM &amp; Key Detector</a>
              <a href="/batch/">Batch Rename (3 loops free)</a>
              <a href="/batch/#pro">LoopBatch Pro ($4.99 once)</a>
              <a href="/loop-length-calculator/">Bars to Seconds Calculator</a>
              <a href="/half-time-double-time/">Half-Time / Double-Time BPM</a>
              <a href="/tap-tempo/">Tap Tempo</a>
              <a href="#top">Back to top</a>
            </nav>
          </section>
        </article>

        <CalculatorLinks current={route.path} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
