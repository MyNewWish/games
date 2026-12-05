import type { AudioBackend, AudioFactory } from '../platform/host';

/** What one note's sound source did. */
interface FakeVoice {
  readonly kind: 'oscillator' | 'noise';
  started: boolean;
  /** Stopped before its scheduled end (`stop()` with no time). */
  cut: boolean;
}

const param = () => ({
  value: 0,
  setValueAtTime() {
    return this;
  },
  exponentialRampToValueAtTime() {
    return this;
  },
  linearRampToValueAtTime() {
    return this;
  },
});

const node = () => ({
  connect() {
    return this;
  },
  disconnect() {},
});

/**
 * A stand-in for the browser's `AudioContext`, for app-level tests: records
 * every sound source the platform starts, and whether it was cut short.
 */
export function fakeAudio() {
  const voices: FakeVoice[] = [];
  let contexts = 0;

  const source = (kind: FakeVoice['kind']) => {
    const voice: FakeVoice = { kind, started: false, cut: false };
    voices.push(voice);
    return {
      ...node(),
      type: 'sine',
      frequency: param(),
      buffer: null,
      loop: false,
      onended: null,
      start() {
        voice.started = true;
      },
      stop(when?: number) {
        if (when === undefined) voice.cut = true;
      },
    };
  };

  const factory: AudioFactory = () => {
    contexts++;
    const backend = {
      currentTime: 0,
      sampleRate: 8000,
      state: 'running',
      destination: node(),
      resume: () => Promise.resolve(),
      createGain: () => ({ ...node(), gain: param() }),
      createBiquadFilter: () => ({
        ...node(),
        type: 'lowpass',
        frequency: param(),
      }),
      createBuffer: (_channels: number, length: number) => {
        const data = new Float32Array(length);
        return { getChannelData: () => data };
      },
      createOscillator: () => source('oscillator'),
      createBufferSource: () => source('noise'),
    };
    return backend as unknown as AudioBackend;
  };

  return {
    factory,
    /** How many audio contexts the app created. */
    contexts: () => contexts,
    /** Sound sources started so far. */
    started: () => voices.filter((voice) => voice.started).length,
    /** Sound sources stopped before their scheduled end. */
    cut: () => voices.filter((voice) => voice.cut).length,
  };
}
