import type { AudioBackend, AudioFactory } from '../platform/host';

/** What one sound source did. */
interface FakeVoice {
  /** The decoded file it played, if it played one (not generated noise). */
  file: string | undefined;
  started: boolean;
  /** Stopped before its scheduled end (`stop()` with no time). */
  cut: boolean;
}

/** A decoded sound file: remembers which bytes it came from. */
interface FakeBuffer {
  readonly file: string;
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
 * `decodeAudioData` decodes the bytes as text (fake files hold their own
 * name) and rejects anything starting with `bad`, like a corrupt file.
 */
export function fakeAudio() {
  const voices: FakeVoice[] = [];
  let contexts = 0;
  let decoded = 0;

  const source = () => {
    const voice: FakeVoice = { file: undefined, started: false, cut: false };
    voices.push(voice);
    const sourceNode = {
      ...node(),
      type: 'sine',
      frequency: param(),
      buffer: null as FakeBuffer | null,
      loop: false,
      onended: null,
      start() {
        voice.started = true;
        voice.file = sourceNode.buffer?.file;
      },
      stop(when?: number) {
        if (when === undefined) voice.cut = true;
      },
    };
    return sourceNode;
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
      createOscillator: source,
      createBufferSource: source,
      decodeAudioData: (data: ArrayBuffer): Promise<FakeBuffer> => {
        const file = new TextDecoder().decode(data);
        if (file.startsWith('bad')) {
          return Promise.reject(new DOMException('Unable to decode'));
        }
        decoded++;
        return Promise.resolve({ file });
      },
    };
    return backend as unknown as AudioBackend;
  };

  return {
    factory,
    /** How many audio contexts the app created. */
    contexts: () => contexts,
    /** How many sound files were decoded. */
    decoded: () => decoded,
    /** Sound sources started so far. */
    started: () => voices.filter((voice) => voice.started).length,
    /** The files played so far, in order. */
    filesPlayed: () =>
      voices.flatMap((voice) =>
        voice.started && voice.file !== undefined ? [voice.file] : [],
      ),
    /** Sound sources stopped before their scheduled end. */
    cut: () => voices.filter((voice) => voice.cut).length,
  };
}
