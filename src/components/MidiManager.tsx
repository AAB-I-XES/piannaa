import { useState, useEffect, useRef } from 'react';
import { Terminal, Cpu, Keyboard, RefreshCw, Layers } from 'lucide-react';

interface MidiManagerProps {
  midiLogs: string[];
  activeNotes: Set<number>;
  sampleRate: number;
  activeVoiceCount: number;
}

export default function MidiManager({ midiLogs, activeNotes, sampleRate, activeVoiceCount }: MidiManagerProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const [cpuUsage, setCpuUsage] = useState(0.4); // simulated performance overhead in DSP thread

  // Auto scroll terminal logs
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [midiLogs]);

  // Simulate subtle live Jitter on DSP thread stats reflecting real audio oscillations
  useEffect(() => {
    const intv = setInterval(() => {
      const activeFactor = activeVoiceCount * 0.12;
      const jitter = (Math.random() - 0.5) * 0.05;
      const baseCpu = 0.25 + activeFactor + jitter;
      setCpuUsage(Math.max(0.1, Math.min(4.8, baseCpu)));
    }, 400);

    return () => clearInterval(intv);
  }, [activeVoiceCount]);

  // Translate MIDI number to conventional note symbols (e.g. 60 -> C4)
  const getNoteSymbol = (midiNum: number) => {
    const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const oct = Math.floor(midiNum / 12) - 1;
    const sym = NAMES[midiNum % 12];
    return `${sym}${oct}`;
  };

  const activeNotesList = Array.from(activeNotes).sort((a, b) => a - b);

  return (
    <div id="midi-station" className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
      {/* Real-time MIDI Terminal logs */}
      <div className="md:col-span-2 glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#10b981] to-transparent opacity-20" />

        <div className="flex flex-col h-full">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="text-sm font-light uppercase tracking-widest text-[#10b981] flex items-center gap-2 font-display">
                <Terminal className="w-4 h-4 text-[#10b981]" />
                MIDI CONNECTION LOGS
              </h2>
              <p className="text-[9px] text-white/40 font-mono tracking-wider mt-1">HARDWARE INPUT PORT LISTENER AND EVENT STREAMS</p>
            </div>
            <div className="flex items-center gap-1.5 animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
              <span className="text-[8px] font-mono font-bold text-[#10b981] uppercase tracking-widest">Listening</span>
            </div>
          </div>

          <div 
            ref={terminalRef}
            id="midi-log-console"
            className="flex-grow bg-[#050506]/90 border border-white/5 rounded-lg p-3.5 h-[160px] overflow-y-auto font-mono text-[11px] text-[#10b981] leading-relaxed space-y-1"
          >
            {midiLogs.length === 0 ? (
              <div className="h-full flex items-center justify-center text-zinc-600 font-mono text-[10px]">
                [READY: PRESS KEYS OR ATTACH MIDI DEVICE TO POPULATE EVENT POOLS]
              </div>
            ) : (
              midiLogs.map((log, index) => (
                <div key={index} className="border-b border-black/20 pb-0.5 whitespace-pre-wrap">
                  <span className="text-emerald-700 font-bold select-none">&gt;&gt; </span>
                  {log}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Real-time Diagnostic overhead telemetry */}
      <div className="glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#7000ff] to-transparent opacity-20" />

        <div>
          <h2 className="text-sm font-light uppercase tracking-widest text-white flex items-center gap-2 font-display mb-1">
            <Cpu className="w-4 h-4 text-[#7000ff]" />
            WASM LOOP TELEMETRY
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mb-4">LOW-LEVEL REGISTER EXPOSURE</p>

          <div className="flex flex-col gap-3 bg-[#050506]/55 p-3.5 rounded-lg border border-white/5">
            {/* Active Voices */}
            <div className="flex justify-between items-center text-[10px]">
              <span className="text-slate-500 font-mono uppercase tracking-wide">POLYPHONY CAP</span>
              <span className="font-bold text-slate-100 font-mono">{activeVoiceCount} / 64</span>
            </div>

            {/* Simulated DSP CPU Load */}
            <div className="flex flex-col gap-1.5 pt-2 border-t border-white/5">
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500 uppercase tracking-wide">DSP THREAD OVERHEAD</span>
                <span className="font-bold text-violet-400">{cpuUsage.toFixed(2)} %</span>
              </div>
              <div className="w-full h-1 bg-[#050506] rounded border border-white/5 overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-[#7000ff] to-pink-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, (cpuUsage / 5) * 100)}%` }}
                />
              </div>
            </div>

            {/* Block Size / Latency */}
            <div className="flex justify-between items-center text-[10px] pt-2 border-t border-white/5">
              <span className="text-slate-500 font-mono uppercase tracking-wide">SAMPLING RESOLUTION</span>
              <span className="font-bold text-slate-100 font-mono">{sampleRate} Hz</span>
            </div>

            {/* Active Register Buffer */}
            <div className="flex flex-col gap-1 pt-2 border-t border-white/5">
              <span className="text-[8px] text-slate-500 font-mono uppercase tracking-wider">Active Register Register</span>
              <div className="flex flex-wrap gap-1 max-h-[45px] overflow-y-auto mt-1">
                {activeNotesList.length === 0 ? (
                  <span className="text-[9px] text-zinc-700 font-mono">[EMPTY REGISTERS]</span>
                ) : (
                  activeNotesList.map((note) => (
                    <span 
                      key={note} 
                      className="bg-white/5 text-[#00f2ff] border border-white/5 text-[9px] font-mono px-1.5 py-0.5 rounded font-bold transition"
                    >
                      {getNoteSymbol(note)}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="text-[8px] text-white/20 font-mono text-center leading-normal mt-4 uppercase">
          Synthesiser loop renders audio blocks asynchronously in high priority AudioContext thread.
        </p>
      </div>
    </div>
  );
}
