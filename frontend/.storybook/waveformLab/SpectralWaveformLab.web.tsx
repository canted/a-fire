import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "../../src/components/Button";
import { useSpectralAudio, type SpectralSource } from "./useSpectralAudio.web";
import { useAudioPlayer } from "./WaveformLabSession";
import { formatAudioTimestamp } from "../../src/lib/audioTimestamp";
import { WAVEFORM_PALETTE, TRACK_DETAIL_OPTIONS, createColorCube, prepareSpectralTimeline, resampleSpectralTimeline, spectralWindow, type SpectralOptions, type SpectralStyle } from "../../src/lib/spectralWaveform";
import styles from "./SpectralWaveformLab.module.css";

const ANCHORS = [
  ["Quiet", "ink"], ["Bass", "red"], ["Mids", "green"], ["Bass + mids", "yellow"],
  ["Treble", "blue"], ["Bass + treble", "purple"], ["Mids + treble", "aqua"], ["All three", "surface"],
] as const;
const VARIANTS = [
  { id: "cube", title: "Token cube", subtitle: "The original idea", description: "Eight token anchors, blended in Oklab. Color follows the strength or balance of all three bands." },
  { id: "dominant", title: "Dominant bands", subtitle: "More separation", description: "A cubic contrast curve suppresses weaker bands. Dominant frequencies become more distinct; equally strong bands still mix." },
  { id: "attacks", title: "Spectral attacks", subtitle: "Change becomes color", description: "Positive changes in band energy light up the waveform. Sustained sound settles into ink; new hits and textures leave colored accents." },
] as const;

// Lab-only palette candidates; production tokens and the approved mapping stay fixed.
const COLOR_TREATMENTS = [
  { id: "cube", title: "Token cube", subtitle: "Original · retained for comparison", description: "The original mapping and palette, preserved here as a reference.", trackDetail: 0, paletteOverrides: {} },
  { id: "track-detail", title: "Track detail", subtitle: "Original Track detail palette", description: "The approved 55% detail mapping with the existing token colors.", trackDetail: TRACK_DETAIL_OPTIONS.trackDetail!, paletteOverrides: {} },
  { id: "catppuccin", title: "Catppuccin Latte", subtitle: "Latte · peach-orange", description: "Latte’s red, green, peach, blue, mauve and teal, with its text and base neutrals. A brighter violet and orange interpretation of the same six roles.", trackDetail: TRACK_DETAIL_OPTIONS.trackDetail!, paletteOverrides: { 0: "#4c4f69", 1: "#d20f39", 2: "#40a02b", 3: "#fe640b", 4: "#1e66f5", 5: "#8839ef", 6: "#179299", 7: "#eff1f5" } },
  { id: "tokyo-night", title: "Tokyo Night", subtitle: "Approved production palette", description: "Coral red, leaf green, orange, periwinkle blue, purple and teal, with blue-toned neutrals.", trackDetail: TRACK_DETAIL_OPTIONS.trackDetail!, paletteOverrides: WAVEFORM_PALETTE },
  { id: "nord", title: "Nord", subtitle: "Muted accents · terracotta", description: "Dusty red, sage green, terracotta, steel blue, mauve and teal, with cool dark and pale neutrals.", trackDetail: TRACK_DETAIL_OPTIONS.trackDetail!, paletteOverrides: { 0: "#2e3440", 1: "#bf616a", 2: "#a3be8c", 3: "#d08770", 4: "#5e81ac", 5: "#b48ead", 6: "#8fbcbb", 7: "#eceff4" } },
  { id: "one-dark", title: "One Dark", subtitle: "Atom accents · orange", description: "Rose red, soft green, orange, clear blue, violet and cyan. Its gray foreground is used as the light anchor.", trackDetail: TRACK_DETAIL_OPTIONS.trackDetail!, paletteOverrides: { 0: "#282c34", 1: "#e06c75", 2: "#98c379", 3: "#d19a66", 4: "#61afef", 5: "#c678dd", 6: "#56b6c2", 7: "#abb2bf" } },
] as const;

export type SpectralWaveformLabProps = {
  sources: SpectralSource[];
  initialSource?: string;
  view?: "comparison" | "color-reserve" | SpectralStyle;
};

export function SpectralWaveformLab(props: SpectralWaveformLabProps) {
  const [allRecordings, setAllRecordings] = useState(false);
  const [selectedPalette, setSelectedPalette] = useState("tokyo-night");
  const player = useAudioPlayer();
  return <div className={styles.lab}>
    <header className={styles.header}>
      <h1>Hear the shape.<br />See the spectrum.</h1>
      <p className={styles.intro}>Compare palettes on one recording, or one palette across every recording.</p>
    </header>
    <div className={styles.sources} role="group" aria-label="Comparison view">
      <Button  size="sm" emphasis={!allRecordings ? "solid" : "outline"} selected={!allRecordings} onPress={() => { player.clearTrack(); setAllRecordings(false); }}>Compare palettes</Button>
      <Button  size="sm" emphasis={allRecordings ? "solid" : "outline"} selected={allRecordings} onPress={() => { player.clearTrack(); setAllRecordings(true); }}>Compare recordings</Button>
    </div>
    {allRecordings ? <>
      <div className={styles.sources} role="group" aria-label="Palette for all recordings">
        {COLOR_TREATMENTS.map(treatment => <Button key={treatment.id}  size="sm" emphasis={selectedPalette === treatment.id ? "solid" : "outline"} selected={selectedPalette === treatment.id} onPress={() => setSelectedPalette(treatment.id)}>{treatment.title}</Button>)}
      </div>
      {!props.sources.length && <p role="status">No recordings selected. Supply an audio source to begin.</p>}
      <div className={styles.recordings}>
        {props.sources.map(source => <SpectralWaveformLabContent key={source.id} sources={[source]} view="color-reserve" selectedTreatment={selectedPalette} compact />)}
      </div>
    </> : <SpectralWaveformLabContent {...props} />}
  </div>;
}

function SpectralWaveformLabContent({ sources, initialSource, view = "color-reserve", selectedTreatment, compact = false }: SpectralWaveformLabProps & { selectedTreatment?: string; compact?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [drawingWidth, setDrawingWidth] = useState(382);
  const id = useId().replace(/:/g, "");
  const [sourceId, setSourceId] = useState(initialSource ?? sources[0]?.id);
  const source = sources.find(item => item.id === sourceId) ?? sources[0];
  const [bassEnd, setBassEnd] = useState(300);
  const [midsEnd, setMidsEnd] = useState(3000);
  const [gain, setGain] = useState(1.8);
  const [smoothing, setSmoothing] = useState(0);
  const [scale, setScale] = useState<SpectralOptions["scale"]>("strength");
  const [zoomCenter, setZoomCenter] = useState<number | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const analysis = useSpectralAudio(source, bassEnd, midsEnd);
  const player = useAudioPlayer();
  const active = player.currentTrack?.id === `spectral-${source?.id}`;
  const duration = analysis.data?.duration ?? 0;
  const time = active ? player.currentTime : 0;
  const visibleWindow = zoomCenter === null ? { start: 0, end: duration } : spectralWindow(duration, zoomCenter);
  const windowDuration = visibleWindow.end - visibleWindow.start;
  const progress = windowDuration ? (time - visibleWindow.start) / windowDuration : 0;
  const showPlayhead = active && progress >= 0 && progress <= 1;
  const toggleZoom = (ratio?: number) => {
    setZoomCenter(zoomCenter === null ? (ratio === undefined ? time : ratio * duration) : null);
  };

  useEffect(() => {
    if (!root.current) return;
    const tokens = getComputedStyle(root.current);
    setPalette(ANCHORS.map(([, token]) => tokens.getPropertyValue(`--color-${token}`).trim()));
  }, []);

  useEffect(() => {
    const target = root.current;
    if (!target || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width > 0) setDrawingWidth(Math.max(1, Math.ceil(entry.contentRect.width)));
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  // The cube timeline also supplies the visible diagnostic band curves.
  const timelines = useMemo(() => {
    if (!analysis.data) return [];
    if (view === "color-reserve") return COLOR_TREATMENTS.filter(variant => !selectedTreatment || variant.id === selectedTreatment).map(variant => ({
      ...variant, timeline: prepareSpectralTimeline(analysis.data!, { scale, gain, smoothing, style: "cube", trackDetail: variant.trackDetail }),
    }));
    return VARIANTS.filter(variant => view === "comparison" || variant.id === view || variant.id === "cube").map(variant => ({
      ...variant, timeline: prepareSpectralTimeline(analysis.data!, { scale, gain, smoothing, style: variant.id }),
    }));
  }, [analysis.data, scale, gain, smoothing, view, selectedTreatment]);

  const prepared = useMemo(() => {
    if (palette.length !== 8) return [];
    return timelines.map(variant => {
      const overrides: Partial<Record<number, string>> = "paletteOverrides" in variant ? variant.paletteOverrides : {};
      const variantPalette = palette.map((value, index) => overrides[index] ?? value);
      const color = createColorCube(variantPalette);
      const frames = resampleSpectralTimeline(variant.timeline, drawingWidth, visibleWindow);
      const top = frames.map((frame, i) => `${(i + 0.5) * 800 / frames.length},${50 - frame.peak * 46}`);
      const bottom = frames.map((frame, i) => `${(i + 0.5) * 800 / frames.length},${50 + frame.peak * 46}`).reverse();
      return { ...variant, variantPalette, frames, contour: `M0,${50 - frames[0].peak * 46} L${top.join(" L")} L800,${50 - frames.at(-1)!.peak * 46} L800,${50 + frames.at(-1)!.peak * 46} L${bottom.join(" L")} L0,${50 + frames[0].peak * 46} Z`, colors: frames.map(frame => color(frame.bands)) };
    });
  }, [timelines, palette, drawingWidth, visibleWindow.start, visibleWindow.end]);
  const baseline = prepared[0];

  const play = () => {
    if (!source || !analysis.data) return;
    if (active) { void player.togglePlayback(); return; }
    const url = new URL(source.url, window.location.href).href;
    void player.playTrack({ id: `spectral-${source.id}`, title: source.title, playbackUrl: url, downloadUrl: url, durationMs: duration * 1000 });
  };

  return (
    <div ref={root} className={`${styles.labContent} ${compact ? styles.compactTrack : ""}`} data-zoomed={zoomCenter !== null}>
      {!compact && <div className={styles.sources} aria-label="Recording">
        {sources.map((item, index) => (
          <Button key={item.id}  emphasis={item.id === source?.id ? "solid" : "outline"} size="sm"
            selected={item.id === source?.id} onPress={() => { player.clearTrack(); setSourceId(item.id); setZoomCenter(null); }}>
            {`${String(index + 1).padStart(2, "0")} ${item.title}`}
          </Button>
        ))}
      </div>}

      {!source ? <p role="status">No recordings selected. Supply an audio source to begin.</p> : <>
        {!compact && <section className={styles.controls} aria-label="Spectral analysis settings">
          <div className={styles.scale}>
            <span className={styles.label}>Color mapping</span>
            <div className={styles.segmented}>
              <Button size="sm"  emphasis={scale === "strength" ? "solid" : "outline"} selected={scale === "strength"} onPress={() => setScale("strength")}>Track strength</Button>
              <Button size="sm"  emphasis={scale === "relative" ? "solid" : "outline"} selected={scale === "relative"} onPress={() => setScale("relative")}>Relative balance</Button>
            </div>
            <p>{scale === "strength" ? "One shared scale for the recording. Quiet passages stay darker." : "Each moment is scaled to its strongest band. Height still shows amplitude."}</p>
          </div>
          <label htmlFor={`${id}-gain`}>{`Sensitivity · ${gain.toFixed(1)}×`}<input id={`${id}-gain`} type="range" min="0.2" max="3" step="0.1" value={gain} onChange={event => setGain(Number(event.target.value))} className={styles.range} /></label>
          <label htmlFor={`${id}-smoothing`}>{`Smoothing · ${Math.round(smoothing * 100)}%`}<input id={`${id}-smoothing`} type="range" min="0" max="0.95" step="0.05" value={smoothing} onChange={event => setSmoothing(Number(event.target.value))} className={styles.range} /></label>
          <label htmlFor={`${id}-bass`}>{`Bass / mids · ${bassEnd} Hz`}<input id={`${id}-bass`} type="range" min="80" max="600" step="10" value={bassEnd} onChange={event => setBassEnd(Number(event.target.value))} className={styles.range} /></label>
          <label htmlFor={`${id}-mids`}>{`Mids / treble · ${midsEnd} Hz`}<input id={`${id}-mids`} type="range" min="1000" max="6000" step="100" value={midsEnd} onChange={event => setMidsEnd(Number(event.target.value))} className={styles.range} /></label>
        </section>}


        {analysis.error && !analysis.data ? <div role="alert" className={styles.status}><h2>Couldn’t analyze this recording</h2><p>{String(analysis.error.message)}</p><Button  size="sm" onPress={() => void analysis.retry()}>Retry analysis</Button></div>
          : analysis.isLoading ? <div role="status" className={styles.status}><h2>Reading the spectrum…</h2><p>Decoding {source.title} and measuring bass, mids, and treble across the full recording.</p></div>
            : baseline && <>
              <div className={styles.zoomControls}>
                {compact && <h2 className={styles.trackTitle}>{source.title}</h2>}
                <Button  size="sm" emphasis="outline" selected={zoomCenter !== null} disabled={duration <= 10} onPress={() => toggleZoom()}>
                  {zoomCenter === null ? "Zoom to 10 seconds" : "Show full track"}
                </Button>
                <span className={styles.time}>{formatAudioTimestamp(visibleWindow.start)}–{formatAudioTimestamp(visibleWindow.end)}</span>
                <span role="status" className={styles.refreshStatus}>{analysis.isRefreshing ? "Updating colors…" : ""}</span>
                {zoomCenter !== null && duration > 10 && <label htmlFor={`${id}-window`}>Zoom window start<input id={`${id}-window`} type="range" min="0" max={duration - 10} step="0.1" value={visibleWindow.start} onChange={event => setZoomCenter(Number(event.target.value) + 5)} className={styles.range} /></label>}
              </div>

              {analysis.error && <p role="alert">Couldn’t refresh the colors. The previous waveform is still shown. <Button size="sm" emphasis="outline"  onPress={() => void analysis.retry()}>Retry analysis</Button></p>}

              <div className={styles.comparison}>
                {prepared.filter(variant => (view === "comparison" || view === "color-reserve") || variant.id === view).map((variant, index) => (
                  <section className={styles.variant} key={variant.id} aria-label={compact ? source.title : variant.title}>
                    {!compact && <div className={styles.rowTitle}><h2>{!compact && <span className={styles.variantNumber}>{String(index + 1).padStart(2, "0")}</span>}{compact ? source.title : variant.title}</h2><span>{variant.subtitle}</span></div>}
                    <Button emphasis="bare" size="md" style={{ width: "100%", padding: 0, backgroundColor: "white" }} onPress={event => toggleZoom(Number.isFinite(event.nativeEvent.locationX) ? Math.max(0, Math.min(1, event.nativeEvent.locationX / drawingWidth)) : undefined)} disabled={duration <= 10} accessibilityLabel={zoomCenter === null ? `Zoom into ${variant.title} waveform` : `Show full ${variant.title} waveform`}>
                      <svg className={styles.wave} viewBox="0 0 800 100" preserveAspectRatio="none" role="img" aria-label={`${variant.title} waveform for ${source.title}`}>
                        <defs><linearGradient id={`${id}-${variant.id}`} x1="0" x2="1" y1="0" y2="0">
                          {variant.colors.map((color, i) => <stop key={i} offset={(i + 0.5) / variant.colors.length} stopColor={color} />)}
                        </linearGradient></defs>
                        <line x1="0" x2="800" y1="50" y2="50" className={styles.axis} />
                        <path className={styles.contour} d={variant.contour} fill={`url(#${id}-${variant.id})`} />
                        {showPlayhead && <line x1={progress * 800} x2={progress * 800} y1="0" y2="100" className={styles.playhead} />}
                      </svg>
                    </Button>
                    {!compact && <p>{variant.description}</p>}
                    {!compact && view === "color-reserve" && <svg className={styles.paletteStrip} viewBox="0 0 192 20" role="img" aria-label={`${variant.title} palette: quiet, bass, mids, bass plus mids, treble, bass plus treble, mids plus treble, all three`}>
                      {variant.variantPalette.map((color, index) => <circle key={index} cx={index * 24 + 10} cy="10" r="7" fill={color}><title>{ANCHORS[index][0]}: {color}</title></circle>)}
                    </svg>}
                  </section>
                ))}
              </div>

        {!compact && <>
        <ul className={styles.legend} aria-label="Color anchors">
          {ANCHORS.map(([label, token]) => <li key={token}><span className={styles[token]} aria-hidden="true" />{label}</li>)}
        </ul>
              {(view === "color-reserve" ? prepared : [baseline]).map(variant => <section key={variant.id} className={styles.bands} aria-label={`Band curves for ${variant.title}`}>
                <div className={styles.rowTitle}><h2>Behind the color · {variant.title}</h2></div>
                <p className={styles.curveLegend}>Bass: pink · Mids: green · Treble: blue</p>
                <svg className={styles.bandGraph} viewBox="0 0 800 70" preserveAspectRatio="none" role="img" aria-label={`The three mapped band curves used by ${variant.title}`}>
                  {["red", "green", "blue"].map((token, band) => <polyline key={token} className={styles[`${token}Line`]} points={variant.frames.map((frame, i) => `${(i + 0.5) * 800 / variant.frames.length},${66 - frame.bands[band] * 62}`).join(" ")} />)}
                </svg>
                <div className={styles.ruler}>{[0, 0.25, 0.5, 0.75, 1].map(ratio => <span key={ratio}>{formatAudioTimestamp(visibleWindow.start + windowDuration * ratio)}</span>)}</div>
              </section>)}
              <footer className={styles.notes}>
                <p>Height = peak amplitude, normalized once per recording. Color = summed band energy, with a shared 95th-percentile reference and logarithmic compression. Silence stays neutral.</p>
                <p>Analysis: 4,096-sample Hann windows · 46 ms steps · 20 Hz–11 kHz. Stereo channel energies are averaged. Attack colors use rising energy with their own shared scale; the balance switch applies to sustained-color views. Track detail expands each band’s 10th–90th percentile range before clipping. It uses the whole selected recording, not the zoom window; these fixtures are 25-second excerpts. Constant and near-absent bands are not stretched.</p>
              </footer>
              </>}
              <div className={styles.transport}>
                <Button  size="sm" disabled={active && player.isLoading} onPress={play}>{`${active && player.isPlaying ? "Pause" : "Play"} ${source.title}`}</Button>
                <span className={styles.time}>{formatAudioTimestamp(time)} / {formatAudioTimestamp(duration)}</span>
                <label htmlFor={`${id}-seek`}>Playback position<input id={`${id}-seek`} type="range" min="0" max={duration} step="0.1" value={time} disabled={!active} onChange={event => player.seekTo(Number(event.target.value))} className={styles.range} /></label>
              </div>
              {active && player.error && <p role="alert">{player.error}</p>}
            </>}
      </>}
    </div>
  );
}
