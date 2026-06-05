/**
 * TypeScript Interfaces and Types for Piano Studio Pro
 */

export enum InstrumentMode {
  GRAND_PIANO = 0,
  CONCERT_PIANO = 1,
  ELECTRIC_PIANO = 2,
  SYNTH_PIANO = 3,
  ORGAN = 4,
  STRINGS = 5,
  BELL = 6,
  CUSTOM = 7,
}

export interface InstrumentConfig {
  id: InstrumentMode;
  name: string;
  description: string;
  category: 'Acoustic' | 'Electric' | 'Synth' | 'Classical';
  icon: string;
}

export interface PerformanceStats {
  activeVoices: number;
  cpuUsage: number; // Simulated DSP overhead
  sampleRate: number;
  latency: number; // in ms
  polyphonyLimit: number;
}

export interface PianoKey {
  note: number; // MIDI number (21 to 108 for 88 keys)
  name: string; // "C4", "D#4", etc.
  type: 'white' | 'black';
  keyboardShortcut: string;
  isPressed: boolean;
  velocity: number;
}

export interface RecordingEvent {
  type: 'note_on' | 'note_off' | 'pedal';
  note?: number;
  velocity?: number;
  time: number; // in milliseconds since recording start
  pedalValue?: boolean;
}

export interface Recording {
  id: string;
  title: string;
  duration: number; // in ms
  events: RecordingEvent[];
  timestamp: string;
}

export interface VisualizerSettings {
  mode: 'spectrum' | 'waveform' | 'particles' | 'glow-grid';
  sensitivity: number;
  colorTheme: 'neon-cyan' | 'amber-fire' | 'emerald-zen' | 'sunset-pink';
}

export interface EqualizerSettings {
  low: number;  // gain [-12, +12] dB
  mid: number;  // gain [-12, +12] dB
  high: number; // gain [-12, +12] dB
}

export interface DelaySettings {
  enabled: boolean;
  time: number;     // delay time [0.1, 1.0] s (or BPM synced fractions)
  feedback: number; // [0.0, 0.95]
  level: number;    // dry-wet [0.0, 1.0]
}

export interface ReverbSettings {
  enabled: boolean;
  size: number;     // room size [0.0, 1.0]
  decay: number;    // [0.0, 1.0]
  level: number;    // dry-wet [0.0, 1.0]
}
