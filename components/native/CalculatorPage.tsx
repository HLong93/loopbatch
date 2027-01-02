import {Copy} from './Copy'
import {BpmChart, FileSize, FrequencyChart} from './ReferenceTools'
import {LfoGrid, TempoMap, VinylPitch} from './SynthTools'
import {Section,Faq} from '../Layout'
import {SiteHeader,SiteFooter} from '../site/SiteChrome'
import type {NativeRouteProps} from './registry'
import MusicCalculator from './MusicCalculator'
import DelayStudio from './DelayStudio'
import Studio from './Studio'
import {DelayChart, KeyChart, NamePreview} from './MixTools'
import {PitchShift, PulseCheck, LoopSamples} from './LoopTools'
import {TransitionPlanner, NamingValidator} from './DjTools'
import TopCalcProFunnel from './TopCalcProFunnel'

const mixTools: Partial<Record<string, typeof DelayChart>> = {
 '/audio-file-size-calculator/': FileSize,
 '/bpm-delay-chart/': BpmChart,
 '/note-to-frequency-chart/': FrequencyChart,
 '/bpm-to-hz-lfo-calculator/': LfoGrid,
 '/tempo-map-calculator/': TempoMap,
 '/vinyl-pitch-rpm-calculator/': VinylPitch,
 '/dj-transition-planner/': TransitionPlanner,
 '/sample-pack-naming-validator/': NamingValidator,
 '/pitch-shift-bpm-calculator/': PitchShift,
 '/half-time-double-time-bpm/': PulseCheck,
 '/loop-length-samples-calculator/': LoopSamples,
 '/bpm-to-ms-delay-calculator/': DelayChart,
 '/camelot-wheel-key-chart/': KeyChart,
 '/daw-bpm-batch-rename-guide/': NamePreview,
}

const groups: [string,[string,string,string][]][] = [
 ['Practice rhythm',[
 ['/dj-transition-planner/','DJ transition planner','Match two decks by BPM and Camelot key'],
 ['/half-time-double-time-bpm/','Check a BPM tag','Compare half and double tempo by genre'],
 ['/tap-tempo/','Tap tempo','Find the beat by ear'],['/metronome/','Online metronome','Practice with a click'],['/swing-calculator/','Swing calculator','Place the offbeat'],['/half-time-double-time/','Half-time and double-time','Compare 70 and 140 BPM']]],
 ['Convert recording time',[
 ['/bpm-delay-chart/','BPM delay chart','Compare straight, dotted and triplet times at 60–200 BPM'],
 ['/note-to-frequency-chart/','Note to frequency chart','Tune an 808 or find the nearest note in Hz'],
 ['/bpm-to-hz-lfo-calculator/','BPM to LFO Hz','Sync modulation and reverb tails'],
 ['/tempo-map-calculator/','Tempo map calculator','Build a cue sheet from bars and tempo changes'],
 ['/vinyl-pitch-rpm-calculator/','Vinyl pitch and RPM','Match BPM and semitones on a turntable'],
 ['/pitch-shift-bpm-calculator/','Pitch shift to BPM','Convert cents, semitones and stretch'],
 ['/loop-length-samples-calculator/','Loop length in samples','Find the nearest frame for a bar line'],
 ['/bpm-to-ms-delay-calculator/','Genre delay presets','Quick 90/124/135/174 BPM delay snapshots & note grid'],
 ['/loop-length-calculator/','Loop & song length','Bars to seconds, m:ss song length, or BPM'],['/bpm-to-ms/','BPM to ms: delay & reverb','Interactive delay, echo preview, LFO Hz & reverb decay'],['/tempo-change-calculator/','Tempo change','Check duration and pitch'],['/samples-to-ms/','Samples to milliseconds','Convert buffer sizes and offsets']]],
 ['Organize files',[
 ['/batch-bpm-analyzer-offline/','Offline batch BPM analyzer','Tag MP3 & WAV BPM offline for DJ crates with zero uploads'],
 ['/mp3-bpm-calculator/','MP3 BPM calculator','Measure MP3, WAV & M4A BPM locally with zero uploads'],
 ['/audio-file-size-calculator/','Audio file size calculator','Convert recording time to MB or GB and back'],
 ['/camelot-wheel-key-chart/','Camelot key chart','Audition compatible keys'],
 ['/daw-bpm-batch-rename-guide/','DAW naming guide','Preview three folder conventions'],
 ['/bpm-key-detector/','BPM & Key Detector','Check tempo and Camelot code'],
 ['/sample-name-generator/','Sample name generator','Preview a name with tempo and key'],
 ['/sample-pack-naming-validator/','Sample pack naming validator','Preview Live, FL Studio and Rekordbox tags'],
 ['/sample-pack-validator/','Sample pack validator','Check filenames, tags and duplicates'],
 ['/batch/','Batch rename','Download renamed loops as a ZIP']]]
]
export function CalculatorLinks({current}:{current?:string}) {
 return <Section title={current?'Related music tools':'Music tools'}>
 <div className="calc-hub">{groups.map(([heading,links])=><div className="calc-group" key={heading}><h3>{heading}</h3>{links.map(([path,title,text])=>path!==current&&<a className="calc-item" key={path} href={path}><strong>{title}</strong>{text}</a>)}</div>)}</div>
 {current?<p><a href="/">Check a loop’s BPM</a></p>:<p><a href="/methodology/">How LoopBatch estimates BPM</a></p>}
 </Section>
}
export default function CalculatorPage({config,content,route}:NativeRouteProps) {
 const MixTool = mixTools[route.path]
 const studio=['/metronome/','/swing-calculator/','/half-time-double-time/','/sample-name-generator/'].includes(route.path)
 return <><SiteHeader config={config} route={route}/><main id="main" className="inside">
 <Section title={content.h1} level={1} band>
 {MixTool ? <MixTool/> :
  route.path==='/bpm-to-ms/' ? <DelayStudio/> :
   <div className="tool-workbench">{studio?<Studio path={route.path}/>:<MusicCalculator path={route.path}/>}</div>}
 <p><Copy text={content.heroText||''}/></p>
 <TopCalcProFunnel path={route.path}/>
 </Section>
 <Section title={content.sections[0].title}>
 {content.sections.map((s,i)=><div key={s.id} id={s.id}>{i>0&&s.title&&<h3>{s.title}</h3>}<p><Copy text={s.body||''}/></p></div>)}
 {content.faq && <Faq items={content.faq}/>}
 </Section>
 {route.path === '/bpm-to-ms/' && <Section id="embed" title="Add a delay calculator to your tutorial">
   <p><a href="/embed/bpm-delay/">Open the tap tempo widget</a>, choose Embed and copy the HTML into your article. Preview at 320 pixels wide and 360 pixels high. The credit link is optional.</p>
   <p>Loading the frame makes one request to audiobpmcalculator.com. Our network provider processes connection information, and some browsers may send existing site cookies with that request. The widget does not read or set cookies, use a microphone or send tap times.</p>
   <p>If your site requires consent, wait for it before loading the frame. If your editor blocks frames, use a plain example instead: at 120 BPM, a quarter note is 500 ms.</p>
 </Section>}
 <CalculatorLinks current={route.path}/>
 </main><SiteFooter config={config}/></>
}
