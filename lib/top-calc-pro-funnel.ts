// Contextual Pro funnel & DAW Cheat Sheet configuration for LoopBatch's Top 4
// organic search landing pages (HLO-1195).
// Pricing truth: Free core calculators & up to 3 loops/batch;
// LoopBatch Pro $4.99 one-time (up to 50 loops/batch, ZIP + CSV manifest).

export type TopCalcFunnelPath =
  | '/pitch-shift-bpm-calculator/'
  | '/tempo-change-calculator/'
  | '/half-time-double-time/'
  | '/metronome/'

export type TopCalcProFunnelConfig = {
  path: TopCalcFunnelPath
  eyebrow: string
  heading: string
  scenarioCopy: string
  specimenFile: string
  specimenBpmToken: string
  specimenKeyToken: string
  specimenExt: string
  pricingTruthLine: string
  proHref: string
  proCtaLabel: string
  freeBatchHref: string
  freeBatchLabel: string
}

export const TOP_CALC_PRO_FUNNEL_PATHS: readonly TopCalcFunnelPath[] = [
  '/pitch-shift-bpm-calculator/',
  '/tempo-change-calculator/',
  '/half-time-double-time/',
  '/metronome/',
] as const

const SHARED_HEADING = 'Batch 50 Loops & Export ZIP + CSV Manifest'
const SHARED_PRICING_TRUTH =
  'Free core calculators & up to 3 loops/batch. LoopBatch Pro is $4.99 one-time for up to 50 loops/batch with Key/Camelot tags, ZIP + mapping.csv — no subscription.'

const CONFIG_BY_PATH: Record<TopCalcFunnelPath, TopCalcProFunnelConfig> = {
  '/pitch-shift-bpm-calculator/': {
    path: '/pitch-shift-bpm-calculator/',
    eyebrow: 'REPITCH & RESAMPLE PACKS · PRO $4.99 ONCE',
    heading: SHARED_HEADING,
    scenarioCopy:
      'Repitched a folder of sampler loops? Detect real BPM, Key & Camelot codes locally on up to 50 loops per batch and export collision-safe renamed files plus mapping.csv.',
    specimenFile: 'Repitched_Lead_',
    specimenBpmToken: '134.7BPM',
    specimenKeyToken: '_8A_Am',
    specimenExt: '.wav',
    pricingTruthLine: SHARED_PRICING_TRUTH,
    proHref: '/batch/?from=pitch-shift-bpm-calculator&workflow=repitch#pro',
    proCtaLabel: 'Batch 50 Loops — $4.99 once',
    freeBatchHref: '/batch/?from=pitch-shift-bpm-calculator',
    freeBatchLabel: 'Try 3 loops free',
  },
  '/tempo-change-calculator/': {
    path: '/tempo-change-calculator/',
    eyebrow: 'STRETCHED STEMS & DJ CRATES · PRO $4.99 ONCE',
    heading: SHARED_HEADING,
    scenarioCopy:
      'Prepping a full stem folder or DJ loop crate before loading your DAW? Once you know your target BPM, unlabeled files like Break_final2.wav slow down every session and trigger wrong auto-warp guesses in Ableton or FL Studio. Tag up to 50 short loops in one local pass (up to 64 MB total; loops up to 30s / 8 MB each) with Key, Camelot tags, collision-safe filenames, and a mapping.csv trail while original files stay untouched.',
    specimenFile: 'Stretched_Break_',
    specimenBpmToken: '120BPM',
    specimenKeyToken: '_11A_F#m',
    specimenExt: '.wav',
    pricingTruthLine: SHARED_PRICING_TRUTH,
    proHref: '/batch/?from=tempo-change-calculator&workflow=tempo-stretch#pro',
    proCtaLabel: 'Unlock 50-loop Pro ($4.99 once)',
    freeBatchHref: '/batch/?from=tempo-change-calculator',
    freeBatchLabel: 'Open Batch Rename (3 loops free)',
  },
  '/half-time-double-time/': {
    path: '/half-time-double-time/',
    eyebrow: 'FIX 70/140 & 80/160 BPM PACKS · PRO $4.99 ONCE',
    heading: SHARED_HEADING,
    scenarioCopy:
      'Cleaning up half-time and double-time BPM tags across an entire drum kit or trap pack? Verify ½× / 2× pulse readings on up to 50 loops locally and export clean ZIP + mapping.csv.',
    specimenFile: 'Trap_Drum_Kit_',
    specimenBpmToken: '140BPM',
    specimenKeyToken: '_5A_Cm',
    specimenExt: '.wav',
    pricingTruthLine: SHARED_PRICING_TRUTH,
    proHref: '/batch/?from=half-time-double-time&workflow=half-double#pro',
    proCtaLabel: 'Batch 50 Loops — $4.99 once',
    freeBatchHref: '/batch/?from=half-time-double-time',
    freeBatchLabel: 'Try 3 loops free',
  },
  '/metronome/': {
    path: '/metronome/',
    eyebrow: 'RECORDED TAKES & CLICK SESSIONS · PRO $4.99 ONCE',
    heading: SHARED_HEADING,
    scenarioCopy:
      'Finished tracking practice riffs or live takes to the click? Drop up to 50 WAV, MP3 or M4A takes locally to tag BPM, Key & Camelot codes and export a collision-safe ZIP + mapping.csv.',
    specimenFile: 'Session_Take_',
    specimenBpmToken: '120BPM',
    specimenKeyToken: '_9A_Em',
    specimenExt: '.wav',
    pricingTruthLine: SHARED_PRICING_TRUTH,
    proHref: '/batch/?from=metronome&workflow=click-session#pro',
    proCtaLabel: 'Batch 50 Loops — $4.99 once',
    freeBatchHref: '/batch/?from=metronome',
    freeBatchLabel: 'Try 3 loops free',
  },
}

export function getTopCalcProFunnelConfig(path: string): TopCalcProFunnelConfig | null {
  return Object.prototype.hasOwnProperty.call(CONFIG_BY_PATH, path)
    ? CONFIG_BY_PATH[path as TopCalcFunnelPath]
    : null
}
