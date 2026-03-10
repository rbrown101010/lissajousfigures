import { useRef, useCallback, useEffect } from "react";
import type { LissajousParams } from "./LissajousCanvas";

export interface AudioParams {
  enabled: boolean;
  volume: number;        // 0..1
  baseFreqHz: number;    // base pitch in Hz (e.g. 220 = A3)
  waveformA: OscillatorType;
  waveformB: OscillatorType;
  detune: number;        // cents of detuning for richness
  reverbMix: number;     // 0..1 dry/wet
  filterFreq: number;    // lowpass filter cutoff Hz
  filterQ: number;       // filter resonance
}

export const defaultAudioParams: AudioParams = {
  enabled: false,
  volume: 0.25,
  baseFreqHz: 220,
  waveformA: "sine",
  waveformB: "sine",
  detune: 0,
  reverbMix: 0.3,
  filterFreq: 2000,
  filterQ: 1,
};

/**
 * Maps Lissajous visual parameters to audio in a mathematically meaningful way:
 *
 * - freqA & freqB: The visual frequency ratio (e.g. 3:2) becomes an audio
 *   interval. freqA * baseHz gives oscillator A's pitch, freqB * baseHz
 *   gives oscillator B. So 3:2 at base 220Hz = 660Hz + 440Hz = a perfect fifth.
 *
 * - phase: Controls the stereo pan. 0° = hard left, 180° = center, 360° = hard right.
 *   This mirrors how phase in a Lissajous figure shifts the visual shape laterally.
 *
 * - amplitude: Maps to master volume (already have a volume slider, but amplitude
 *   also scales it so the visual size = perceived loudness).
 *
 * - glowIntensity: Adds harmonic overtones via filter resonance boost.
 *
 * - animSpeed: Modulates an LFO tremolo rate when animation is on.
 */
export function useLissajousAudio(
  lissajousParams: LissajousParams,
  audioParams: AudioParams
) {
  const ctxRef = useRef<AudioContext | null>(null);
  const oscARef = useRef<OscillatorNode | null>(null);
  const oscBRef = useRef<OscillatorNode | null>(null);
  const gainARef = useRef<GainNode | null>(null);
  const gainBRef = useRef<GainNode | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const filterRef = useRef<BiquadFilterNode | null>(null);
  const convolverRef = useRef<ConvolverNode | null>(null);
  const dryGainRef = useRef<GainNode | null>(null);
  const wetGainRef = useRef<GainNode | null>(null);
  const lfoRef = useRef<OscillatorNode | null>(null);
  const lfoGainRef = useRef<GainNode | null>(null);
  const isRunningRef = useRef(false);

  // Create a simple impulse response for reverb
  const createReverb = useCallback((ctx: AudioContext) => {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2; // 2 second reverb tail
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        // Exponential decay with random noise
        data[i] =
          (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
      }
    }
    return impulse;
  }, []);

  const start = useCallback(() => {
    if (isRunningRef.current) return;

    const ctx = new AudioContext();
    ctxRef.current = ctx;

    // Oscillators
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscARef.current = oscA;
    oscBRef.current = oscB;

    // Individual gains for each oscillator
    const gainA = ctx.createGain();
    const gainB = ctx.createGain();
    gainARef.current = gainA;
    gainBRef.current = gainB;
    gainA.gain.value = 0.5;
    gainB.gain.value = 0.5;

    // LFO for tremolo (tied to animation speed)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfoRef.current = lfo;
    lfoGainRef.current = lfoGain;
    lfo.frequency.value = 0;
    lfoGain.gain.value = 0;
    lfo.connect(lfoGain);

    // Filter
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filterRef.current = filter;

    // Panner
    const panner = ctx.createStereoPanner();
    pannerRef.current = panner;

    // Master gain (with LFO modulation)
    const masterGain = ctx.createGain();
    masterGainRef.current = masterGain;
    lfoGain.connect(masterGain.gain); // LFO modulates master volume

    // Reverb (convolver)
    const convolver = ctx.createConvolver();
    convolver.buffer = createReverb(ctx);
    convolverRef.current = convolver;

    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();
    dryGainRef.current = dryGain;
    wetGainRef.current = wetGain;

    // Signal chain:
    // oscA -> gainA -\
    //                  +-> filter -> panner -> masterGain -> dry/wet -> destination
    // oscB -> gainB -/
    oscA.connect(gainA);
    oscB.connect(gainB);
    gainA.connect(filter);
    gainB.connect(filter);
    filter.connect(panner);
    panner.connect(masterGain);

    // Dry path
    masterGain.connect(dryGain);
    dryGain.connect(ctx.destination);

    // Wet path (reverb)
    masterGain.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(ctx.destination);

    // Start oscillators
    oscA.start();
    oscB.start();
    lfo.start();

    // Fade in gently
    masterGain.gain.setValueAtTime(0, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(
      audioParams.volume * (lissajousParams.amplitude / 100),
      ctx.currentTime + 0.1
    );

    isRunningRef.current = true;
  }, [createReverb, audioParams.volume, lissajousParams.amplitude]);

  const stop = useCallback(() => {
    if (!isRunningRef.current || !ctxRef.current) return;
    const ctx = ctxRef.current;

    // Fade out to avoid clicks
    if (masterGainRef.current) {
      masterGainRef.current.gain.linearRampToValueAtTime(
        0,
        ctx.currentTime + 0.15
      );
    }

    setTimeout(() => {
      oscARef.current?.stop();
      oscBRef.current?.stop();
      lfoRef.current?.stop();
      ctxRef.current?.close();
      ctxRef.current = null;
      oscARef.current = null;
      oscBRef.current = null;
      isRunningRef.current = false;
    }, 200);
  }, []);

  // Update audio parameters reactively
  useEffect(() => {
    if (!isRunningRef.current || !ctxRef.current) return;
    const ctx = ctxRef.current;
    const now = ctx.currentTime;
    const ramp = 0.08; // 80ms ramp for smooth transitions

    // Frequency mapping: visual freq ratio -> audio interval
    // freqA * baseHz and freqB * baseHz
    const hzA = lissajousParams.freqA * audioParams.baseFreqHz;
    const hzB = lissajousParams.freqB * audioParams.baseFreqHz;

    if (oscARef.current) {
      oscARef.current.frequency.linearRampToValueAtTime(hzA, now + ramp);
      oscARef.current.type = audioParams.waveformA;
      oscARef.current.detune.linearRampToValueAtTime(
        audioParams.detune,
        now + ramp
      );
    }
    if (oscBRef.current) {
      oscBRef.current.frequency.linearRampToValueAtTime(hzB, now + ramp);
      oscBRef.current.type = audioParams.waveformB;
      oscBRef.current.detune.linearRampToValueAtTime(
        -audioParams.detune, // opposite detune for stereo width
        now + ramp
      );
    }

    // Phase -> stereo pan: 0°=-1, 90°=0, 180°=1, 270°=0, 360°=-1
    // Map using cos so 90° = center (matches Lissajous visual convention)
    if (pannerRef.current) {
      const pan = -Math.cos((lissajousParams.phase * Math.PI) / 180);
      pannerRef.current.pan.linearRampToValueAtTime(pan, now + ramp);
    }

    // Volume: audioParams.volume * (amplitude/100)
    if (masterGainRef.current) {
      const vol = audioParams.volume * (lissajousParams.amplitude / 100);
      masterGainRef.current.gain.linearRampToValueAtTime(vol, now + ramp);
    }

    // Filter
    if (filterRef.current) {
      filterRef.current.frequency.linearRampToValueAtTime(
        audioParams.filterFreq,
        now + ramp
      );
      filterRef.current.Q.linearRampToValueAtTime(
        audioParams.filterQ + (lissajousParams.glowIntensity / 80) * 10,
        now + ramp
      );
    }

    // Reverb dry/wet
    if (dryGainRef.current && wetGainRef.current) {
      dryGainRef.current.gain.linearRampToValueAtTime(
        1 - audioParams.reverbMix,
        now + ramp
      );
      wetGainRef.current.gain.linearRampToValueAtTime(
        audioParams.reverbMix,
        now + ramp
      );
    }

    // LFO: tied to animation
    if (lfoRef.current && lfoGainRef.current) {
      if (lissajousParams.animate) {
        lfoRef.current.frequency.linearRampToValueAtTime(
          lissajousParams.animSpeed * 3, // tremolo rate
          now + ramp
        );
        lfoGainRef.current.gain.linearRampToValueAtTime(
          audioParams.volume * 0.15, // subtle tremolo depth
          now + ramp
        );
      } else {
        lfoGainRef.current.gain.linearRampToValueAtTime(0, now + ramp);
      }
    }
  }, [lissajousParams, audioParams]);

  // Start/stop based on enabled
  useEffect(() => {
    if (audioParams.enabled && !isRunningRef.current) {
      start();
    } else if (!audioParams.enabled && isRunningRef.current) {
      stop();
    }
    return () => {
      if (isRunningRef.current) stop();
    };
  }, [audioParams.enabled, start, stop]);

  return { start, stop, isRunning: isRunningRef.current };
}
