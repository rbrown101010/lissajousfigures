import { useState, useRef, useCallback } from "react";
import LissajousCanvas, {
  type LissajousParams,
} from "@/components/LissajousCanvas";
import {
  useLissajousAudio,
  defaultAudioParams,
  type AudioParams,
} from "@/components/useLissajousAudio";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Play,
  Pause,
  Download,
  RotateCcw,
  Sparkles,
  Plus,
  Trash2,
  Copy,
  Volume2,
  VolumeX,
} from "lucide-react";

const PRESETS: Record<string, Partial<LissajousParams>> = {
  classic: { freqA: 3, freqB: 2, phase: 90, lineWidth: 2 },
  infinity: { freqA: 2, freqB: 1, phase: 90, lineWidth: 2.5 },
  trefoil: { freqA: 3, freqB: 2, phase: 45, lineWidth: 2 },
  star: { freqA: 5, freqB: 4, phase: 90, lineWidth: 1.5 },
  flower: { freqA: 7, freqB: 6, phase: 90, lineWidth: 1 },
  ribbon: { freqA: 3, freqB: 4, phase: 60, lineWidth: 3 },
  wave: { freqA: 1, freqB: 2, phase: 45, lineWidth: 2 },
  spiral: { freqA: 5, freqB: 6, phase: 30, lineWidth: 1 },
};

const defaultParams: LissajousParams = {
  freqA: 3,
  freqB: 2,
  phase: 90,
  amplitude: 90,
  lineWidth: 2,
  strokeColor: "#00ffff",
  glowColor: "#00ffff",
  glowIntensity: 20,
  glowEnabled: true,
  trailFade: 0,
  rotation: 0,
  scale: 1,
  points: 1000,
  bgColor: "#0a0a10",
  gradientEnabled: true,
  gradientEndColor: "#b44aff",
  animate: false,
  animSpeed: 0.5,
  animMode: "phase",
  rainbowEnabled: false,
  rainbowSpeed: 1,
};

interface SavedFigure {
  id: string;
  name: string;
  params: LissajousParams;
}

export default function Lissajous() {
  const [params, setParams] = useState<LissajousParams>(defaultParams);
  const [audioParams, setAudioParams] = useState<AudioParams>(defaultAudioParams);
  const [savedFigures, setSavedFigures] = useState<SavedFigure[]>([]);
  const [figureName, setFigureName] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Audio engine — reacts to every param change
  useLissajousAudio(params, audioParams);

  const update = useCallback(
    (key: keyof LissajousParams, value: number | string | boolean) => {
      setParams((p) => ({ ...p, [key]: value }));
    },
    []
  );

  const updateAudio = useCallback(
    (key: keyof AudioParams, value: number | string | boolean) => {
      setAudioParams((p) => ({ ...p, [key]: value }));
    },
    []
  );

  const applyPreset = (name: string) => {
    const preset = PRESETS[name];
    if (preset) setParams((p) => ({ ...p, ...preset }));
  };

  const reset = () => setParams(defaultParams);

  const saveFigure = () => {
    const name = figureName.trim() || `Figure ${savedFigures.length + 1}`;
    setSavedFigures((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name, params: { ...params } },
    ]);
    setFigureName("");
  };

  const loadFigure = (fig: SavedFigure) => setParams({ ...fig.params });

  const deleteFigure = (id: string) =>
    setSavedFigures((prev) => prev.filter((f) => f.id !== id));

  const duplicateFigure = (fig: SavedFigure) => {
    setSavedFigures((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: `${fig.name} copy`,
        params: { ...fig.params },
      },
    ]);
  };

  const exportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "lissajous.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const exportSVG = () => {
    const {
      freqA,
      freqB,
      phase,
      amplitude,
      lineWidth,
      strokeColor,
      points,
      rotation,
      scale,
      glowEnabled,
      glowColor,
      glowIntensity,
      bgColor,
    } = params;
    const size = 600;
    const cx = size / 2;
    const cy = size / 2;
    const amp = (amplitude / 100) * cx * 0.85;
    const totalPhase = (phase * Math.PI) / 180;

    let pathD = "";
    for (let i = 0; i <= points; i++) {
      const t = (i / points) * Math.PI * 2;
      const x = amp * Math.sin(freqA * t + totalPhase);
      const y = amp * Math.sin(freqB * t);
      pathD += `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    }

    const glowFilter = glowEnabled
      ? `<defs><filter id="glow"><feGaussianBlur stdDeviation="${glowIntensity / 4}" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
      : "";

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${bgColor}"/>
  ${glowFilter}
  <g transform="translate(${cx},${cy}) rotate(${rotation}) scale(${scale})">
    <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round"${glowEnabled ? ` filter="url(#glow)" style="filter: drop-shadow(0 0 ${glowIntensity}px ${glowColor})"` : ""}/>
  </g>
</svg>`;

    const blob = new Blob([svg], { type: "image/svg+xml" });
    const link = document.createElement("a");
    link.download = "lissajous.svg";
    link.href = URL.createObjectURL(blob);
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Header */}
      <header className="border-b border-border px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          <h1 className="font-syne text-lg font-bold tracking-tight">
            Lissajous Studio
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateAudio("enabled", !audioParams.enabled)}
            className={audioParams.enabled ? "text-primary" : ""}
          >
            {audioParams.enabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => update("animate", !params.animate)}
          >
            {params.animate ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4" />
            )}
          </Button>
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw className="w-4 h-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={exportPNG}>
            <Download className="w-4 h-4 mr-1" /> PNG
          </Button>
          <Button variant="outline" size="sm" onClick={exportSVG}>
            <Download className="w-4 h-4 mr-1" /> SVG
          </Button>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Canvas area */}
        <div className="flex-1 flex items-center justify-center p-4 min-h-[300px]">
          <div className="w-full max-w-[600px] aspect-square">
            <LissajousCanvas
              params={params}
              width={600}
              height={600}
              onCanvasRef={(c) => {
                canvasRef.current = c;
              }}
            />
          </div>
        </div>

        {/* Controls panel */}
        <div className="w-full md:w-[340px] border-t md:border-t-0 md:border-l border-border overflow-y-auto bg-card/50">
          <Tabs defaultValue="shape" className="w-full">
            <TabsList className="w-full grid grid-cols-5 rounded-none border-b border-border bg-transparent h-10">
              <TabsTrigger
                value="shape"
                className="rounded-none text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
              >
                Shape
              </TabsTrigger>
              <TabsTrigger
                value="style"
                className="rounded-none text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
              >
                Style
              </TabsTrigger>
              <TabsTrigger
                value="effects"
                className="rounded-none text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
              >
                Effects
              </TabsTrigger>
              <TabsTrigger
                value="sound"
                className="rounded-none text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
              >
                Sound
              </TabsTrigger>
              <TabsTrigger
                value="saved"
                className="rounded-none text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
              >
                Library
              </TabsTrigger>
            </TabsList>

            {/* Shape Tab */}
            <TabsContent value="shape" className="p-4 space-y-5 mt-0">
              {/* Presets */}
              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">
                  Presets
                </Label>
                <Select onValueChange={applyPreset}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Choose a preset..." />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.keys(PRESETS).map((key) => (
                      <SelectItem key={key} value={key} className="text-xs">
                        {key.charAt(0).toUpperCase() + key.slice(1)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <SliderControl
                label="Frequency A"
                value={params.freqA}
                min={1}
                max={20}
                step={1}
                onChange={(v) => update("freqA", v)}
              />
              <SliderControl
                label="Frequency B"
                value={params.freqB}
                min={1}
                max={20}
                step={1}
                onChange={(v) => update("freqB", v)}
              />
              <SliderControl
                label="Phase (°)"
                value={params.phase}
                min={0}
                max={360}
                step={1}
                onChange={(v) => update("phase", v)}
              />
              <SliderControl
                label="Amplitude"
                value={params.amplitude}
                min={10}
                max={100}
                step={1}
                onChange={(v) => update("amplitude", v)}
              />
              <SliderControl
                label="Resolution"
                value={params.points}
                min={100}
                max={5000}
                step={100}
                onChange={(v) => update("points", v)}
              />
              <SliderControl
                label="Rotation (°)"
                value={params.rotation}
                min={0}
                max={360}
                step={1}
                onChange={(v) => update("rotation", v)}
              />
              <SliderControl
                label="Scale"
                value={params.scale}
                min={0.1}
                max={2}
                step={0.05}
                onChange={(v) => update("scale", v)}
              />
            </TabsContent>

            {/* Style Tab */}
            <TabsContent value="style" className="p-4 space-y-5 mt-0">
              <SliderControl
                label="Line Width"
                value={params.lineWidth}
                min={0.5}
                max={10}
                step={0.5}
                onChange={(v) => update("lineWidth", v)}
              />

              <ColorControl
                label="Stroke Color"
                value={params.strokeColor}
                onChange={(v) => update("strokeColor", v)}
              />

              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  Gradient
                </Label>
                <Switch
                  checked={params.gradientEnabled}
                  onCheckedChange={(v) => update("gradientEnabled", v)}
                />
              </div>

              {params.gradientEnabled && (
                <ColorControl
                  label="Gradient End"
                  value={params.gradientEndColor}
                  onChange={(v) => update("gradientEndColor", v)}
                />
              )}

              <ColorControl
                label="Background"
                value={params.bgColor}
                onChange={(v) => update("bgColor", v)}
              />

              {/* Quick color palette */}
              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">
                  Quick Colors
                </Label>
                <div className="flex flex-wrap gap-2">
                  {[
                    "#00ffff",
                    "#ff00ff",
                    "#ffff00",
                    "#00ff88",
                    "#ff4488",
                    "#4488ff",
                    "#ff8844",
                    "#ffffff",
                    "#ff0000",
                    "#00ff00",
                    "#8844ff",
                    "#ff6600",
                  ].map((c) => (
                    <button
                      key={c}
                      className="w-7 h-7 rounded-md border border-border hover:scale-110 transition-transform"
                      style={{ backgroundColor: c }}
                      onClick={() => {
                        update("strokeColor", c);
                        update("glowColor", c);
                      }}
                    />
                  ))}
                </div>
              </div>
            </TabsContent>

            {/* Effects Tab */}
            <TabsContent value="effects" className="p-4 space-y-5 mt-0">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">Glow</Label>
                <Switch
                  checked={params.glowEnabled}
                  onCheckedChange={(v) => update("glowEnabled", v)}
                />
              </div>

              {params.glowEnabled && (
                <>
                  <SliderControl
                    label="Glow Intensity"
                    value={params.glowIntensity}
                    min={0}
                    max={80}
                    step={1}
                    onChange={(v) => update("glowIntensity", v)}
                  />
                  <ColorControl
                    label="Glow Color"
                    value={params.glowColor}
                    onChange={(v) => update("glowColor", v)}
                  />
                </>
              )}

              <div className="border-t border-border pt-4">
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs text-muted-foreground">
                    Rainbow Mode
                  </Label>
                  <Switch
                    checked={params.rainbowEnabled}
                    onCheckedChange={(v) => update("rainbowEnabled", v)}
                  />
                </div>
                {params.rainbowEnabled && (
                  <SliderControl
                    label="Rainbow Speed"
                    value={params.rainbowSpeed}
                    min={0.1}
                    max={5}
                    step={0.1}
                    onChange={(v) => update("rainbowSpeed", v)}
                  />
                )}
              </div>

              <div className="border-t border-border pt-4">
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-xs text-muted-foreground">
                    Animation
                  </Label>
                  <Switch
                    checked={params.animate}
                    onCheckedChange={(v) => update("animate", v)}
                  />
                </div>
                {params.animate && (
                  <>
                    <div className="mb-4">
                      <Label className="text-xs text-muted-foreground mb-2 block">
                        Animation Mode
                      </Label>
                      <Select
                        value={params.animMode}
                        onValueChange={(v) => update("animMode", v)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="phase" className="text-xs">
                            Phase Shift — rotates the figure
                          </SelectItem>
                          <SelectItem value="draw" className="text-xs">
                            Draw — traces the curve with a glowing head
                          </SelectItem>
                          <SelectItem value="colorCycle" className="text-xs">
                            Color Cycle — animates colors along the curve
                          </SelectItem>
                          <SelectItem value="breathe" className="text-xs">
                            Breathe — pulses glow, scale &amp; rotation
                          </SelectItem>
                          <SelectItem value="morph" className="text-xs">
                            Morph — oscillates the phase back and forth
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <SliderControl
                      label="Speed"
                      value={params.animSpeed}
                      min={0.05}
                      max={3}
                      step={0.05}
                      onChange={(v) => update("animSpeed", v)}
                    />
                  </>
                )}
              </div>
            </TabsContent>

            {/* Sound Tab */}
            <TabsContent value="sound" className="p-4 space-y-5 mt-0">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">
                  Sound On
                </Label>
                <Switch
                  checked={audioParams.enabled}
                  onCheckedChange={(v) => updateAudio("enabled", v)}
                />
              </div>

              {/* Math info panel */}
              <div className="bg-secondary/50 rounded-md p-3 space-y-1">
                <p className="text-[10px] text-muted-foreground font-mono">
                  Osc A: {params.freqA} x {audioParams.baseFreqHz} ={" "}
                  <span className="text-primary">
                    {params.freqA * audioParams.baseFreqHz} Hz
                  </span>
                </p>
                <p className="text-[10px] text-muted-foreground font-mono">
                  Osc B: {params.freqB} x {audioParams.baseFreqHz} ={" "}
                  <span className="text-primary">
                    {params.freqB * audioParams.baseFreqHz} Hz
                  </span>
                </p>
                <p className="text-[10px] text-muted-foreground font-mono">
                  Ratio: {params.freqA}:{params.freqB} ={" "}
                  <span className="text-accent">
                    {getIntervalName(params.freqA, params.freqB)}
                  </span>
                </p>
                <p className="text-[10px] text-muted-foreground font-mono">
                  Pan: {(-Math.cos((params.phase * Math.PI) / 180)).toFixed(2)}{" "}
                  ({params.phase}° phase)
                </p>
              </div>

              <SliderControl
                label="Volume"
                value={audioParams.volume}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => updateAudio("volume", v)}
              />

              <SliderControl
                label="Base Frequency (Hz)"
                value={audioParams.baseFreqHz}
                min={55}
                max={880}
                step={1}
                onChange={(v) => updateAudio("baseFreqHz", v)}
              />

              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">
                  Waveform A
                </Label>
                <Select
                  value={audioParams.waveformA}
                  onValueChange={(v) => updateAudio("waveformA", v)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sine" className="text-xs">Sine — pure tone</SelectItem>
                    <SelectItem value="triangle" className="text-xs">Triangle — soft</SelectItem>
                    <SelectItem value="square" className="text-xs">Square — buzzy</SelectItem>
                    <SelectItem value="sawtooth" className="text-xs">Sawtooth — bright</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs text-muted-foreground mb-2 block">
                  Waveform B
                </Label>
                <Select
                  value={audioParams.waveformB}
                  onValueChange={(v) => updateAudio("waveformB", v)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sine" className="text-xs">Sine — pure tone</SelectItem>
                    <SelectItem value="triangle" className="text-xs">Triangle — soft</SelectItem>
                    <SelectItem value="square" className="text-xs">Square — buzzy</SelectItem>
                    <SelectItem value="sawtooth" className="text-xs">Sawtooth — bright</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <SliderControl
                label="Detune (cents)"
                value={audioParams.detune}
                min={0}
                max={50}
                step={1}
                onChange={(v) => updateAudio("detune", v)}
              />

              <SliderControl
                label="Filter Cutoff (Hz)"
                value={audioParams.filterFreq}
                min={100}
                max={8000}
                step={50}
                onChange={(v) => updateAudio("filterFreq", v)}
              />

              <SliderControl
                label="Filter Resonance"
                value={audioParams.filterQ}
                min={0.1}
                max={20}
                step={0.1}
                onChange={(v) => updateAudio("filterQ", v)}
              />

              <SliderControl
                label="Reverb"
                value={audioParams.reverbMix}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => updateAudio("reverbMix", v)}
              />

              <div className="bg-secondary/30 rounded-md p-3">
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  The two oscillators use the same frequency ratio as the
                  visual curve. Change Freq A/B on the Shape tab and hear
                  the musical interval change. Phase controls stereo pan.
                  Glow intensity adds filter resonance. Animation adds tremolo.
                </p>
              </div>
            </TabsContent>

            {/* Saved / Library Tab */}
            <TabsContent value="saved" className="p-4 space-y-4 mt-0">
              <div className="flex gap-2">
                <Input
                  placeholder="Name this figure..."
                  value={figureName}
                  onChange={(e) => setFigureName(e.target.value)}
                  className="h-8 text-xs"
                />
                <Button size="sm" onClick={saveFigure} className="shrink-0 h-8">
                  <Plus className="w-3 h-3 mr-1" /> Save
                </Button>
              </div>

              {savedFigures.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">
                  No saved figures yet. Create something beautiful and save it
                  here.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedFigures.map((fig) => (
                    <div
                      key={fig.id}
                      className="flex items-center justify-between bg-secondary/50 rounded-md px-3 py-2"
                    >
                      <button
                        className="text-xs font-medium hover:text-primary transition-colors text-left flex-1"
                        onClick={() => loadFigure(fig)}
                      >
                        {fig.name}
                        <span className="block text-[10px] text-muted-foreground">
                          {fig.params.freqA}:{fig.params.freqB} · phase{" "}
                          {fig.params.phase}°
                        </span>
                      </button>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0"
                          onClick={() => duplicateFigure(fig)}
                        >
                          <Copy className="w-3 h-3" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-destructive"
                          onClick={() => deleteFigure(fig.id)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between items-center mb-1.5">
        <Label className="text-xs text-muted-foreground">{label}</Label>
        <span className="text-xs font-mono text-primary">
          {step >= 1 ? value : value.toFixed(2)}
        </span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
        className="w-full"
      />
    </div>
  );
}

function ColorControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-2">
        <span className="text-[10px] font-mono text-muted-foreground">
          {value}
        </span>
        <label className="relative">
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          />
          <div
            className="w-7 h-7 rounded-md border border-border cursor-pointer hover:scale-110 transition-transform"
            style={{ backgroundColor: value }}
          />
        </label>
      </div>
    </div>
  );
}

/** Map a frequency ratio to a musical interval name */
function getIntervalName(a: number, b: number): string {
  const ratio = a / b;
  // Common just-intonation intervals
  const intervals: [number, string][] = [
    [1, "Unison"],
    [2, "Octave"],
    [3 / 2, "Perfect 5th"],
    [4 / 3, "Perfect 4th"],
    [5 / 4, "Major 3rd"],
    [6 / 5, "Minor 3rd"],
    [5 / 3, "Major 6th"],
    [8 / 5, "Minor 6th"],
    [9 / 8, "Major 2nd"],
    [16 / 15, "Minor 2nd"],
    [15 / 8, "Major 7th"],
    [16 / 9, "Minor 7th"],
    [7 / 4, "Harmonic 7th"],
    [7 / 6, "Septimal minor 3rd"],
    [3, "Octave + 5th"],
    [4, "2 Octaves"],
    [5 / 2, "Octave + Maj 3rd"],
    [7 / 5, "Tritone"],
    [10 / 7, "Tritone"],
  ];
  // Check both ratio and its inverse
  for (const [r, name] of intervals) {
    if (Math.abs(ratio - r) < 0.001 || Math.abs(1 / ratio - r) < 0.001) {
      return name;
    }
  }
  return `${a}:${b}`;
}
