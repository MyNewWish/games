import type {
  GameSound,
  SoundEffect,
  SoundFile,
  SoundNote,
} from './game-contract';
import type { SafeStorage } from './safe-storage';
import { PLATFORM_PREFIX } from './game-storage';

/** The parts of the Web Audio API the engine uses (`AudioContext` in browsers). */
export type AudioBackend = Pick<
  AudioContext,
  | 'currentTime'
  | 'destination'
  | 'sampleRate'
  | 'state'
  | 'resume'
  | 'createOscillator'
  | 'createGain'
  | 'createBiquadFilter'
  | 'createBuffer'
  | 'createBufferSource'
  | 'decodeAudioData'
>;

/** Makes the audio backend, or `undefined` where the browser has none. */
export type AudioFactory = () => AudioBackend | undefined;

/** The browser's `AudioContext`, or `undefined` where it is missing or refuses. */
export const browserAudio: AudioFactory = () => {
  try {
    const Context =
      typeof window === 'undefined'
        ? undefined
        : (window.AudioContext as typeof AudioContext | undefined);
    return Context ? new Context() : undefined;
  } catch {
    return undefined;
  }
};

/** The site-wide mute setting, kept apart from every game's saved data. */
export const MUTED_KEY = `${PLATFORM_PREFIX}muted`;

/** Overall loudness of every game, so effects at volume 1 aren't harsh. */
const MASTER_VOLUME = 0.5;
const MIN_FREQUENCY = 20;
const MAX_FREQUENCY = 20_000;
const MAX_DURATION = 5;
const QUIET = 0.0001;
/** A sound file still loading after this long is skipped, not played late. */
const MAX_FILE_WAIT_MS = 500;

/** A sound file being fetched and decoded, or done. */
type Clip = {
  buffer?: AudioBuffer;
  failed: boolean;
  readonly ready: Promise<void>;
};

const isFile = (note: SoundNote | SoundFile): note is SoundFile =>
  'file' in note;

/** Only this site's own files (or inlined `data:` / `blob:` URLs) may play. */
function isOwnUrl(url: string): boolean {
  try {
    const parsed = new URL(url, document.baseURI);
    return (
      parsed.protocol === 'data:' ||
      parsed.protocol === 'blob:' ||
      parsed.origin === window.location.origin
    );
  } catch {
    return false;
  }
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const finite = (value: number | undefined, fallback: number) =>
  value !== undefined && Number.isFinite(value) ? value : fallback;

/** A playing sound that can be cut short. */
type Voice = { stop(): void };

/** One mounted game's sound: what the game gets as `ctx.sound`. */
export interface SoundChannel {
  readonly sound: GameSound;
  /** Stops this game's sounds for good (the game unmounted). */
  dispose(): void;
}

/**
 * The one audio engine the play page shares between games: a single
 * `AudioContext` with a master gain. Mute is site-wide and remembered under
 * the platform's own storage key, so "Reset progress" leaves it alone.
 * Nothing plays while the tab is hidden, and hiding the tab stops what is
 * playing.
 */
export interface SoundEngine {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
  /** A channel for one mounted game. */
  channel(): SoundChannel;
  /** Stops everything and removes the engine's listeners. */
  dispose(): void;
}

export function createSoundEngine(
  store: SafeStorage,
  createAudio: AudioFactory = browserAudio,
): SoundEngine {
  let muted = store.getItem(MUTED_KEY) === 'true';
  let audio: { backend: AudioBackend; master: GainNode } | undefined;
  let audioFailed = false;
  let noise: AudioBuffer | undefined;
  const clips = new Map<string, Clip>();
  const channels = new Set<Set<Voice>>();

  /** Creates the audio context on first use; browsers allow it after a tap or key press. */
  const ensureAudio = () => {
    if (audio || audioFailed) return audio;
    try {
      const backend = createAudio();
      if (!backend) {
        audioFailed = true;
        return undefined;
      }
      const master = backend.createGain();
      master.gain.value = muted ? 0 : MASTER_VOLUME;
      master.connect(backend.destination);
      audio = { backend, master };
    } catch {
      audioFailed = true;
    }
    return audio;
  };

  const wake = (backend: AudioBackend) => {
    if (backend.state === 'suspended') {
      backend.resume().catch(() => {
        // Still locked until the next tap or key press.
      });
    }
  };

  const noiseBuffer = (backend: AudioBackend) => {
    if (!noise) {
      const length = Math.floor(backend.sampleRate);
      noise = backend.createBuffer(1, length, backend.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    return noise;
  };

  const playNote = (
    backend: AudioBackend,
    master: GainNode,
    note: SoundNote,
    voices: Set<Voice>,
  ) => {
    const duration = clamp(finite(note.duration, 0), 0, MAX_DURATION);
    const volume = clamp(finite(note.volume, 1), 0, 1);
    if (duration <= 0 || volume <= 0) return;
    const start = backend.currentTime + clamp(finite(note.delay, 0), 0, 10);
    const end = start + duration;
    const attack = Math.min(0.01, duration / 4);

    const envelope = backend.createGain();
    envelope.gain.setValueAtTime(QUIET, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(QUIET, end);

    let source: AudioScheduledSourceNode;
    if (note.wave === 'noise') {
      const buffer = backend.createBufferSource();
      buffer.buffer = noiseBuffer(backend);
      buffer.loop = true;
      source = buffer;
    } else {
      const oscillator = backend.createOscillator();
      oscillator.type = note.wave ?? 'sine';
      const from = clamp(
        finite(note.frequency, 440),
        MIN_FREQUENCY,
        MAX_FREQUENCY,
      );
      oscillator.frequency.setValueAtTime(from, start);
      if (note.endFrequency !== undefined) {
        const to = clamp(
          finite(note.endFrequency, from),
          MIN_FREQUENCY,
          MAX_FREQUENCY,
        );
        oscillator.frequency.exponentialRampToValueAtTime(to, end);
      }
      source = oscillator;
    }

    let last: AudioNode = source;
    if (note.lowpass !== undefined) {
      const filter = backend.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = clamp(
        finite(note.lowpass, MAX_FREQUENCY),
        MIN_FREQUENCY,
        MAX_FREQUENCY,
      );
      source.connect(filter);
      last = filter;
    }
    last.connect(envelope);
    envelope.connect(master);

    const voice: Voice = {
      stop: () => {
        voices.delete(voice);
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
        envelope.disconnect();
      },
    };
    voices.add(voice);
    source.onended = () => {
      voices.delete(voice);
      envelope.disconnect();
    };
    source.start(start);
    source.stop(end + 0.02);
  };

  /** Fetches and decodes a sound file once; later calls share the result. */
  const loadClip = (backend: AudioBackend, url: string): Clip => {
    const known = clips.get(url);
    if (known) return known;
    if (!isOwnUrl(url)) {
      const refused: Clip = { failed: true, ready: Promise.resolve() };
      clips.set(url, refused);
      return refused;
    }
    const clip: Clip = {
      failed: false,
      ready: fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
          return response.arrayBuffer();
        })
        .then((data) => backend.decodeAudioData(data))
        .then((buffer) => {
          clip.buffer = buffer;
        })
        .catch(() => {
          // Missing or undecodable: the game plays on without this sound.
          clip.failed = true;
        }),
    };
    clips.set(url, clip);
    return clip;
  };

  const startFile = (
    backend: AudioBackend,
    master: GainNode,
    buffer: AudioBuffer,
    note: SoundFile,
    voices: Set<Voice>,
  ) => {
    const volume = clamp(finite(note.volume, 1), 0, 1);
    if (volume <= 0) return;
    const source = backend.createBufferSource();
    source.buffer = buffer;
    const gain = backend.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(master);
    const voice: Voice = {
      stop: () => {
        voices.delete(voice);
        try {
          source.stop();
        } catch {
          // Already stopped.
        }
        gain.disconnect();
      },
    };
    voices.add(voice);
    source.onended = () => {
      voices.delete(voice);
      gain.disconnect();
    };
    source.start(backend.currentTime + clamp(finite(note.delay, 0), 0, 10));
  };

  /** Plays a sound file now if it is loaded, or when it arrives if that is soon. */
  const playFile = (
    backend: AudioBackend,
    master: GainNode,
    note: SoundFile,
    voices: Set<Voice>,
    stillWanted: () => boolean,
  ) => {
    const clip = loadClip(backend, note.file);
    if (clip.buffer) {
      startFile(backend, master, clip.buffer, note, voices);
      return;
    }
    if (clip.failed) return;
    const asked = Date.now();
    void clip.ready.then(() => {
      if (
        clip.buffer &&
        Date.now() - asked <= MAX_FILE_WAIT_MS &&
        stillWanted()
      ) {
        startFile(backend, master, clip.buffer, note, voices);
      }
    });
  };

  const stopAll = (voices: Set<Voice>) => {
    for (const voice of [...voices]) voice.stop();
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      for (const voices of channels) stopAll(voices);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  // Browsers keep audio locked until the player taps, clicks or presses a key.
  // Only while a game is open, so the store page never creates an audio context.
  const unlock = () => {
    if (channels.size === 0) return;
    const ready = ensureAudio();
    if (ready) wake(ready.backend);
  };
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', unlock, true);

  return {
    get muted() {
      return muted;
    },
    setMuted(next) {
      muted = next;
      store.setItem(MUTED_KEY, String(next));
      if (audio) {
        audio.master.gain.value = next ? 0 : MASTER_VOLUME;
        if (next) for (const voices of channels) stopAll(voices);
      }
    },
    channel() {
      const voices = new Set<Voice>();
      let open = true;
      channels.add(voices);
      const canPlay = () =>
        open && !muted && document.visibilityState !== 'hidden';
      return {
        sound: {
          play(effect: SoundEffect) {
            if (!canPlay()) return;
            const ready = ensureAudio();
            if (!ready) return;
            wake(ready.backend);
            for (const note of effect) {
              try {
                if (isFile(note)) {
                  playFile(ready.backend, ready.master, note, voices, canPlay);
                } else {
                  playNote(ready.backend, ready.master, note, voices);
                }
              } catch {
                // A bad note never breaks the game.
              }
            }
          },
          preload(effect: SoundEffect) {
            if (!open) return;
            const ready = ensureAudio();
            if (!ready) return;
            for (const note of effect) {
              if (isFile(note)) loadClip(ready.backend, note.file);
            }
          },
        },
        dispose() {
          open = false;
          stopAll(voices);
          channels.delete(voices);
        },
      };
    },
    dispose() {
      for (const voices of channels) stopAll(voices);
      channels.clear();
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
    },
  };
}
