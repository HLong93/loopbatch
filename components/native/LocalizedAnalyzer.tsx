"use client";

import { useEffect, useRef, useState } from "react";
import { issue, readAudio } from "@/lib/decode";
import { tempo } from "@/lib/tempo";
import { Dropzone, PrimaryAction, ToolFrame } from "../Layout";
import AudioWaveform from "./AudioWaveform";

const copy = {
  es: {
    engine: "Análisis en el navegador", zeroUpload: "100% LOCAL", idle: "En espera", drop: "Arrastra un loop aquí", change: "Cambiar archivo",
    working: "Analizando el pulso…", many: "Elige un solo archivo de audio.",
    error: "No se ha podido leer el audio. Prueba con otro WAV, MP3 o M4A.",
    empty: "El archivo está vacío. Elige una grabación con audio.",
    high: "Confianza alta", low: "Confianza baja. Comprueba el pulso de oído.",
    none: "No se distingue el pulso. Introduce el tempo a mano.",
    manual: "Ajustar BPM", bad: "Introduce un tempo mayor que cero.",
    preview: "Vista previa del nombre", confirm: "Confirmar BPM", done: "Nombre confirmado", download: "Descargar copia",
    noJS: "Activa JavaScript para analizar el audio en tu navegador.",
  },
  de: {
    engine: "Analyse im Browser", zeroUpload: "100% LOKAL", idle: "Bereit", drop: "Loop hier ablegen", change: "Datei wechseln",
    working: "Tempo wird ermittelt…", many: "Wähle nur eine Audiodatei aus.",
    error: "Die Audiodatei lässt sich nicht lesen. Versuche es mit einer anderen WAV-, MP3- oder M4A-Datei.",
    empty: "Die Datei ist leer. Wähle eine Aufnahme mit Ton aus.",
    high: "Hohe Zuverlässigkeit", low: "Unsichere Messung. Prüfe den Takt nach Gehör.",
    none: "Kein klarer Puls erkennbar. Gib das Tempo von Hand ein.",
    manual: "BPM anpassen", bad: "Gib ein Tempo größer als null ein.",
    preview: "Vorschau des Dateinamens", confirm: "BPM bestätigen", done: "Dateiname bestätigt", download: "Kopie herunterladen",
    noJS: "Aktiviere JavaScript für die Audioanalyse im Browser.",
  },
};

type Reading = ReturnType<typeof tempo> & { file: File };
type State = { stage: "idle" | "working" } | { stage: "error"; code: string } | { stage: "result"; reading: Reading };

// Compact localized controls use the same local decoder and pulse detector as the English studio.
export default function LocalizedAnalyzer({ lang, choose }: { lang: keyof typeof copy; choose: string }) {
  const t = copy[lang];
  const [state, setState] = useState<State>({ stage: "idle" });
  const [over, setOver] = useState(false);
  const job = useRef(0);
  useEffect(() => () => { job.current++; }, []);

  async function select(files: FileList | null) {
    if (!files?.length) return;
    const id = ++job.current;
    if (files.length !== 1) return setState({ stage: "error", code: "multiple_files" });
    const file = files[0];
    setState({ stage: "working" });
    try {
      const audio = await readAudio(file);
      if (id === job.current) setState({ stage: "result", reading: { file, ...tempo(audio) } });
    } catch (error) {
      if (id === job.current) setState({ stage: "error", code: issue(error).code });
    }
  }

  const code = state.stage === "error" ? state.code : undefined;
  return (
    <div data-clarity-mask="true" data-tool="loop-tempo">
      <ToolFrame label={t.engine} state={state.stage} error={code} className="locale-console">
        <div className="tool-bar">
          <div className="tool-bar-specs"><span className="tool-dot" />{t.engine}</div>
          <div className="tool-bar-specs">{["WAV", "MP3", "M4A"].map(format => <span className="spec-chip" key={format}>{format}</span>)}<span className="spec-chip hw-chip-zero">{t.zeroUpload}</span></div>
        </div>
        <div className="tool-stage">
          {state.stage !== "result" && (
            <div className="oled-screen idle-screen" aria-hidden="true">
              <div className="idle-readout"><strong>--.- BPM</strong><div className="idle-status"><small>{state.stage === "working" ? "…" : t.idle}</small></div></div>
              <AudioWaveform buffer={null} bpm={120} />
            </div>
          )}
          <div onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={event => { event.preventDefault(); setOver(false); void select(event.dataTransfer.files); }}>
            <Dropzone over={over} choose={state.stage === "result" ? t.change : choose} file={
              <input type="file" accept=".wav,.mp3,.m4a,audio/mp4" data-clarity-mask="true" data-tool-input="audio"
                onChange={event => { void select(event.target.files); event.target.value = ""; }} />
            }>
              <strong>{state.stage === "result" ? state.reading.file.name : t.drop}</strong>
            </Dropzone>
          </div>
          <noscript>{t.noJS}</noscript>
          {state.stage === "working" && <p role="status">{t.working}</p>}
          {code && <p role="alert">{code === "multiple_files" ? t.many : code.startsWith("empty_") ? t.empty : t.error}</p>}
          {state.stage === "result" && <Result reading={state.reading} lang={lang} />}
        </div>
      </ToolFrame>
    </div>
  );
}

function Result({ reading: { file, bpm, strong }, lang }: { reading: Reading; lang: keyof typeof copy }) {
  const t = copy[lang];
  const [text, setText] = useState(bpm ? String(bpm).replace(".", ",") : "");
  const [confirmed, setConfirmed] = useState(false);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const value = Number(text.replace(",", "."));
  const valid = /^\d+(?:[.,]\d+)?$/.test(text.trim()) && Number.isFinite(value) && value > 0;
  const name = file.name.replace(/(?:_\d+(?:\.\d+)?BPM)?(\.[^.]+)$/i, `_${value}BPM$1`);
  function adjust(next: string) { setConfirmed(false); setText(next); }
  return (
    <div className="locale-reading" data-tool-output="filename">
      <div role="status">
        <strong className="figure">{bpm ? bpm.toLocaleString(lang) : "—"} BPM</strong>
        <p>{!bpm ? t.none : strong ? t.high : t.low}</p>
      </div>
      {url && <audio controls src={url} preload="metadata" aria-label={file.name} />}
      {bpm > 0 && <div className="choices">{[0.5, 1, 2].map(scale => (
        <button type="button" key={scale} className="ss-secondary" aria-pressed={value === bpm * scale}
          onClick={() => adjust(String(bpm * scale).replace(".", ","))}>{(bpm * scale).toLocaleString(lang)} BPM</button>
      ))}</div>}
      <label>{t.manual}<input inputMode="decimal" data-bpm="" value={text} onChange={event => adjust(event.target.value)} aria-invalid={!valid} /></label>
      {valid ? <>
        <span>{confirmed ? t.done : t.preview}</span>
        <output data-name="">{name}</output>
        {confirmed ? <a className="ss-primary" href={url} download={name}>{t.download}</a>
          : <PrimaryAction onClick={() => setConfirmed(true)}>{t.confirm}</PrimaryAction>}
      </> : text && <p role="alert">{t.bad}</p>}
    </div>
  );
}
