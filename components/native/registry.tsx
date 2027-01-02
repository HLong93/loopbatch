import AbletonClipBpmPage from "./AbletonClipBpmPage";
import AbletonAutoDetectBpmPage from "./AbletonAutoDetectBpmPage";
import AbletonFindBpmClipPage from "./AbletonFindBpmClipPage";
import MixedInKeyComparison from "./MixedInKeyComparison";
import OpenKeyScanComparison from "./OpenKeyScanComparison";
import TunebatComparison from "./TunebatComparison";
import TunebatVsMixedInKeyPage from "./TunebatVsMixedInKeyPage";
import KeyBpmDetectorPage from "./KeyBpmDetectorPage";
import Mp3BpmCalculatorPage from "./Mp3BpmCalculatorPage";
import OfflineBatchBpmPage from "./OfflineBatchBpmPage";
import CalculatorPage from "./CalculatorPage";
import TapTempoPage from "./TapTempoPage";
import PackValidatorPage from "./PackValidatorPage";
import AudioBatchSplitterPage from "./AudioBatchSplitterPage";
import MethodologyPage from "./MethodologyPage";
import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import HelpPage from "./HelpPage";
import BeatmakersPage from "./BeatmakersPage";
import InvoicePage from "./InvoicePage";
import LocalizedHomePage from "./LocalizedHomePage";
import ProducerPage from "./ProducerPage";
import BatchPage from "./BatchPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/es/": LocalizedHomePage,
  "/de/": LocalizedHomePage,
  "/fr/": ProducerPage,
  "/ja/": ProducerPage,
  "/pt/": ProducerPage,
  "/loop-length-calculator/": CalculatorPage,
  "/bpm-to-ms/": CalculatorPage,
  "/bpm-to-ms-delay-calculator/": CalculatorPage,
  "/audio-file-size-calculator/": CalculatorPage,
  "/bpm-delay-chart/": CalculatorPage,
  "/note-to-frequency-chart/": CalculatorPage,
  "/bpm-to-hz-lfo-calculator/": CalculatorPage,
  "/tempo-map-calculator/": CalculatorPage,
  "/vinyl-pitch-rpm-calculator/": CalculatorPage,
  "/dj-transition-planner/": CalculatorPage,
  "/sample-pack-naming-validator/": CalculatorPage,
  "/pitch-shift-bpm-calculator/": CalculatorPage,
  "/half-time-double-time-bpm/": CalculatorPage,
  "/loop-length-samples-calculator/": CalculatorPage,
  "/camelot-wheel-key-chart/": CalculatorPage,
  "/daw-bpm-batch-rename-guide/": CalculatorPage,
  "/tempo-change-calculator/": CalculatorPage,
  "/metronome/": CalculatorPage,
  "/swing-calculator/": CalculatorPage,
  "/half-time-double-time/": CalculatorPage,
  "/sample-name-generator/": CalculatorPage,
  "/sample-pack-validator/": PackValidatorPage,
  "/audio-batch-splitter/": AudioBatchSplitterPage,
  "/samples-to-ms/": CalculatorPage,
  "/batch/": BatchPage,
  "/batch-bpm-analyzer-offline/": OfflineBatchBpmPage,
  "/bpm-key-detector/": KeyBpmDetectorPage,
  "/mp3-bpm-calculator/": Mp3BpmCalculatorPage,
  "/guides/ableton-original-clip-bpm/": AbletonClipBpmPage,
  "/guides/ableton-auto-detect-bpm/": AbletonAutoDetectBpmPage,
  "/ableton-find-bpm-of-clip/": AbletonFindBpmClipPage,
  "/vs-mixed-in-key/": MixedInKeyComparison,
  "/vs-openkeyscan/": OpenKeyScanComparison,
  "/vs-tunebat/": TunebatComparison,
  "/tunebat-vs-mixed-in-key/": TunebatVsMixedInKeyPage,
  "/tap-tempo/": TapTempoPage,
  "/help/": HelpPage,
  "/for-beatmakers/": BeatmakersPage,
  "/invoice/": InvoicePage,
  "/methodology/": MethodologyPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};

