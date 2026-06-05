import { useEffect, useRef, useState } from 'react';
import { PianoAudioDriver } from './audio/audio_driver';
import { InstrumentMode, Recording } from './types';
import LandingPage from './components/LandingPage';
import PianoKeyboard from './components/PianoKeyboard';
import AudioControls from './components/AudioControls';
import VisualizerPanel from './components/VisualizerPanel';
import RecordingControls from './components/RecordingControls';
import MidiManager from './components/MidiManager';
import { Activity, Cpu, Music, Play, Terminal, Keyboard } from 'lucide-react';
import { motion } from 'motion/react';

// Maps computer keyboard letters directly to standard piano notes
const COMPUTER_KEY_MAP: Record<string, number> = {
  // Middle C C4 region
  'a': 60, // C4
  'w': 61, // C#4
  's': 62, // D4
  'e': 63, // D#4
  'd': 64, // E4
  'f': 65, // F4
  't': 66, // F#4
  'g': 67, // G4
  'y': 68, // G#4
  'h': 69, // A4
  'u': 70, // A#4
  'j': 71, // B4
  // C5 upper octave
  'k': 72, // C5
  'o': 73, // C#5
  'l': 74, // D5
  'p': 75, // D#5
  ';': 76, // E5
  "'": 77, // F5
  '[': 78, // F#5
  'z': 79, // G5 (wrap helper)
  ']': 80, // G#5
  'x': 81, // A5
  '9': 82, // A#5
  'c': 83, // B5
  'v': 84, // C6
  'b': 85, // D6
  'n': 86, // E6
  'm': 87, // F6
};

export default function App() {
  const [isEngineLoaded, setIsEngineLoaded] = useState(false);
  const audioDriverRef = useRef<PianoAudioDriver>(new PianoAudioDriver());

  // Real-time voice states synchronized with keyboard and MIDI manager visuals
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());
  const [activeVoiceCount, setActiveVoiceCount] = useState(0);
  const [midiLogs, setMidiLogs] = useState<string[]>([]);
  
  // Controls & Preset State
  const [instrument, setInstrument] = useState<InstrumentMode>(InstrumentMode.GRAND_PIANO);
  const [masterVol, setMasterVol] = useState(0.8);
  const [reverbLevel, setReverbLevel] = useState(0.35);
  const [delayLevel, setDelayLevel] = useState(0.2);
  const [octaveOffset, setOctaveOffset] = useState(0);
  const [transpose, setTranspose] = useState(0);
  const [sustainActive, setSustainActive] = useState(false);

  // Recording Tapes State
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [metronomeActive, setMetronomeActive] = useState(false);

  // Tracking keystrokes to ignore system 'e.repeat' holds
  const pressedKeysRef = useRef<Set<string>>(new Set());

  // Enter studio and initialize driver, WASM compiler and Web MIDI hooks
  const handleEnterStudio = async (onProgress: (msg: string) => void) => {
    const driver = audioDriverRef.current;
    
    await driver.initialize(onProgress, (note, velocity, active) => {
      // Triggered either by Keyboard, Web MIDI or Recording Playback
      setActiveNotes((prev) => {
        const next = new Set(prev);
        if (active) {
          next.add(note);
        } else {
          next.delete(note);
        }
        return next;
      });

      // Keep detailed live MIDI notes log inside MidiManager terminal pool
      if (active) {
        logMidiEvent(`Keystroke trigger Down: Note ${note} | Velocity ${Math.round(velocity * 127)}`);
      } else {
        logMidiEvent(`Keystroke trigger Up: Note ${note}`);
      }
    });

    // Listen to diagnostic active voices counter directly mapped inside WASM registries
    driver.setStatsListener((count) => {
      setActiveVoiceCount(count);
    });

    // Listen to MIDI hardware device registrations
    driver.setMidiLogListener((log) => {
      logMidiEvent(`[HARDWARE ENGINE] ${log}`);
    });

    setIsEngineLoaded(true);
  };

  const logMidiEvent = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false, fractionalSecondDigits: 3 as any });
    setMidiLogs((prev) => [...prev.slice(-38), `[${timestamp}] ${msg}`]);
  };

  // Bind computer typing key strokes to realistic pitch mapping
  useEffect(() => {
    if (!isEngineLoaded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent input letter bindings if user is actively writing in Track Name input
      if (document.activeElement?.tagName === 'INPUT' && document.activeElement.getAttribute('type') === 'text') {
        return;
      }

      const key = e.key.toLowerCase();
      if (e.repeat || pressedKeysRef.current.has(key)) return;

      const baseMidiNote = COMPUTER_KEY_MAP[key];
      if (baseMidiNote !== undefined) {
        e.preventDefault();
        pressedKeysRef.current.add(key);

        // Calculate pitch based on Octave & Transpose shifts
        const pitch = baseMidiNote + (octaveOffset * 12) + transpose;
        // Limit pitch boundary matching actual piano frame (Note 21 to 108)
        if (pitch >= 21 && pitch <= 108) {
          audioDriverRef.current.triggerNoteOn(pitch, 0.85);
        }
      }

      // Add spacebar mapping to toggle sustain pedal damper hold!
      if (e.code === 'Space') {
        e.preventDefault();
        setSustainActive(true);
        audioDriverRef.current.setSustainPedal(true);
        logMidiEvent("[PEDAL LATCH] Damper hold spacebar ON");
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' && document.activeElement.getAttribute('type') === 'text') {
        return;
      }

      const key = e.key.toLowerCase();
      pressedKeysRef.current.delete(key);

      const baseMidiNote = COMPUTER_KEY_MAP[key];
      if (baseMidiNote !== undefined) {
        e.preventDefault();
        const pitch = baseMidiNote + (octaveOffset * 12) + transpose;
        if (pitch >= 21 && pitch <= 108) {
          audioDriverRef.current.triggerNoteOff(pitch);
        }
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setSustainActive(false);
        audioDriverRef.current.setSustainPedal(false);
        logMidiEvent("[PEDAL LATCH] Damper hold spacebar OFF");
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isEngineLoaded, octaveOffset, transpose]);

  // Adjust parameters inside Audio Driver state
  const handleSetInstrument = (mode: InstrumentMode) => {
    setInstrument(mode);
    audioDriverRef.current.setInstrumentMode(mode);
    logMidiEvent(`Preset swap: Synthesizer voice updated to instrument ID ${mode}`);
  };

  const handleSetMasterVol = (vol: number) => {
    setMasterVol(vol);
    audioDriverRef.current.setMasterVolume(vol);
  };

  const handleSetReverb = (lvl: number) => {
    setReverbLevel(lvl);
    audioDriverRef.current.setReverbLevel(lvl);
  };

  const handleSetDelay = (lvl: number) => {
    setDelayLevel(lvl);
    audioDriverRef.current.setDelayLevel(lvl);
  };

  const handleSetOctave = (offset: number) => {
    setOctaveOffset(offset);
    audioDriverRef.current.setOctaveOffset(offset);
    logMidiEvent(`Octave transposer: Shift level adjusted to ${offset}`);
  };

  const handleSetTranspose = (val: number) => {
    setTranspose(val);
    audioDriverRef.current.setTranspose(val);
    logMidiEvent(`Semitones shift transposer: Shift level adjusted to ${val}`);
  };

  const handleSetSustainHold = (active: boolean) => {
    setSustainActive(active);
    audioDriverRef.current.setSustainPedal(active);
    logMidiEvent(`Pedal damper mode: hold toggled to ${active ? 'ENABLED' : 'RELEASED'}`);
  };

  // Tape Deck Recording callbacks
  const handleStartRecording = () => {
    audioDriverRef.current.startRecording();
    setIsRecording(true);
    logMidiEvent("Tape Deck: Capturing audio note event logs active...");
  };

  const handleStopRecording = (title: string) => {
    const rec = audioDriverRef.current.stopRecording(title);
    setIsRecording(false);
    if (rec) {
      logMidiEvent(`Tape Deck: Performance saved successfully to memory as asset '${rec.title}'`);
    }
    return rec;
  };

  const handlePlayRecording = (rec: Recording, onComplete: () => void) => {
    setIsPlaying(true);
    audioDriverRef.current.playRecording(rec, () => {
      setIsPlaying(false);
      onComplete();
    });
  };

  const handleStopPlayback = () => {
    audioDriverRef.current.stopPlayback();
    setIsPlaying(false);
  };

  const handleSetBpm = (val: number) => {
    setBpm(val);
    audioDriverRef.current.setBpm(val);
  };

  const handleToggleMetronome = () => {
    const next = !metronomeActive;
    setMetronomeActive(next);
    if (next) {
      audioDriverRef.current.startMetronome();
      logMidiEvent(`Clock metronome ACTIVE at ${bpm} BPM`);
    } else {
      audioDriverRef.current.stopMetronome();
      logMidiEvent("Clock metronome MUTED");
    }
  };

  // Standby Landing screen until compilation completes
  if (!isEngineLoaded) {
    return <LandingPage onEnter={handleEnterStudio} />;
  }

  return (
    <div className="min-h-screen bg-[#050506] text-slate-300 font-sans pb-12 overflow-x-hidden select-none">
      {/* Top dashboard navigation bar */}
      <header className="bg-[#0a0a0c] border-b border-white/5 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-tr from-[#00f2ff] to-[#7000ff] rounded flex items-center justify-center shadow-md">
              <span className="text-black font-black text-xs font-display">PS</span>
            </div>
            <div>
              <h1 className="text-base font-light tracking-[0.16em] text-white font-display leading-none">
                PIANO <span className="font-bold">STUDIO PRO</span>
              </h1>
              <span className="text-[8px] font-mono font-medium block text-slate-500 uppercase tracking-widest leading-none mt-1">
                WASM DSP ENGINE v2.4.0
              </span>
            </div>
          </div>

          <div className="flex items-center gap-8 text-[11px] uppercase tracking-wider font-mono">
            <div className="hidden lg:flex gap-5">
              <span className="opacity-50">CPU <b className="text-[#a855f7]">{(activeVoiceCount * 0.15 + 1.2).toFixed(1)}%</b></span>
              <span className="opacity-50">POLYPHONY <b className="text-[#00f2ff]">{activeVoiceCount} / 64</b></span>
              <span className="opacity-50">LATENCY <b className="neon-text">1.2ms</b></span>
            </div>
            
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)] animate-pulse"></div>
              <span className="text-emerald-400 font-medium text-xs">MIDI STALL ACTIVE</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main dashboard console workspace */}
      <main className="max-w-7xl mx-auto px-6 mt-8 flex flex-col gap-6">
        {/* Row 1: Visualizer oscilloscope and audio profile mixer */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
          {/* Visualizer take-up */}
          <div className="lg:col-span-1 h-full min-h-[300px]">
            <VisualizerPanel 
              getAnalyser={() => audioDriverRef.current.getAnalyser()} 
              activeVoiceCount={activeVoiceCount}
            />
          </div>
          
          {/* Mixer controls (including instrument selections) takes up 2/3 width */}
          <div className="lg:col-span-2">
            <AudioControls 
              currentInstrument={instrument}
              onSetInstrument={handleSetInstrument}
              masterVol={masterVol}
              onSetMasterVol={handleSetMasterVol}
              reverbLevel={reverbLevel}
              onSetReverbLevel={handleSetReverb}
              delayLevel={delayLevel}
              onSetDelayLevel={handleSetDelay}
              octave={octaveOffset}
              onSetOctave={handleSetOctave}
              transpose={transpose}
              onSetTranspose={handleSetTranspose}
              sustainActive={sustainActive}
              onSetSustain={handleSetSustainHold}
            />
          </div>
        </div>

        {/* Row 2: 88-Key virtual piano bed console */}
        <section className="w-full">
          <PianoKeyboard 
            activeNotes={activeNotes}
            onNoteOn={(note, velocity) => audioDriverRef.current.triggerNoteOn(note, velocity)}
            onNoteOff={(note) => audioDriverRef.current.triggerNoteOff(note)}
            octaveOffset={octaveOffset}
          />
        </section>

        {/* Row 3: Recording desk controllers, tempo clicks, and saved clips */}
        <section className="w-full">
          <RecordingControls 
            isRecording={isRecording}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
            isPlaying={isPlaying}
            onPlayRecording={handlePlayRecording}
            onStopPlayback={handleStopPlayback}
            exportToWav={(rec, percentCb) => audioDriverRef.current.exportRecordingToWav(rec, percentCb)}
            bpm={bpm}
            onSetBpm={handleSetBpm}
            metronomeActive={metronomeActive}
            onToggleMetronome={handleToggleMetronome}
          />
        </section>

        {/* Row 4: MIDI hardware logging console & Low-level DSP diagnostic statistics */}
        <section className="w-full">
          <MidiManager 
            midiLogs={midiLogs}
            activeNotes={activeNotes}
            sampleRate={audioDriverRef.current.getAnalyser()?.sampleRate || 44100}
            activeVoiceCount={activeVoiceCount}
          />
        </section>

        {/* Desktop Help Guide info box */}
        <div className="glass rounded-xl p-5 text-center">
          <p className="text-[10px] font-mono text-white/40 uppercase tracking-widest flex items-center justify-center gap-2">
            <Keyboard className="w-4 h-4 text-[#00f2ff]" />
            Computer Keyboard Mapping Reference
          </p>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 text-[11px] font-mono text-slate-400 leading-normal max-w-4xl mx-auto">
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>C4 (Middle-C)</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">A</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>C#4</span><kbd className="text-[#c084fc] font-bold bg-[#050506] px-1 rounded">W</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>D4</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">S</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>D#4</span><kbd className="text-[#c084fc] font-bold bg-[#050506] px-1 rounded">E</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>E4</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">D</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>F4</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">F</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>F#4</span><kbd className="text-[#c084fc] font-bold bg-[#050506] px-1 rounded">T</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>G4</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">G</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>G#4</span><kbd className="text-[#c084fc] font-bold bg-[#050506] px-1 rounded">Y</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>A4</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">H</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>A#4</span><kbd className="text-[#c084fc] font-bold bg-[#050506] px-1 rounded">U</kbd></div>
            <div className="bg-white/5 p-2 border border-white/5 rounded-lg flex justify-between"><span>B4</span><kbd className="text-[#00f2ff] font-bold bg-[#050506] px-1 rounded">J</kbd></div>
          </div>
          <p className="text-[10px] text-slate-500 font-mono mt-3 uppercase tracking-wider">
            * Hold <kbd className="bg-white/10 text-slate-200 px-1 rounded select-none font-bold">SPACEBAR</kbd> as temporary sustain pedal damper hold.
          </p>
        </div>
      </main>
    </div>
  );
}
