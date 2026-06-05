import { Music, Zap, Layers, Bell, Activity, Plus, Minus, Settings, ShieldAlert, Waves } from 'lucide-react';
import { InstrumentMode } from '../types';

interface AudioControlsProps {
  currentInstrument: InstrumentMode;
  onSetInstrument: (instrument: InstrumentMode) => void;
  masterVol: number;
  onSetMasterVol: (val: number) => void;
  reverbLevel: number;
  onSetReverbLevel: (val: number) => void;
  delayLevel: number;
  onSetDelayLevel: (val: number) => void;
  octave: number;
  onSetOctave: (val: number) => void;
  transpose: number;
  onSetTranspose: (val: number) => void;
  sustainActive: boolean;
  onSetSustain: (val: boolean) => void;
}

const INSTRUMENT_LIST = [
  {
    mode: InstrumentMode.GRAND_PIANO,
    name: 'Steinway Grand',
    category: 'Acoustic',
    description: 'Rich, full-bodied Steinway grand model with acoustic physical hammer harmonics.',
    icon: Music,
    color: 'from-amber-500 to-amber-700',
    glowColor: 'shadow-amber-500/20'
  },
  {
    mode: InstrumentMode.CONCERT_PIANO,
    name: 'Concert Grand',
    category: 'Acoustic',
    description: 'Bright, high-contrast Yamaha concert grand modeled for maximum brilliance.',
    icon: Waves,
    color: 'from-cyan-500 to-cyan-700',
    glowColor: 'shadow-cyan-500/20'
  },
  {
    mode: InstrumentMode.ELECTRIC_PIANO,
    name: 'Rhodes EP',
    category: 'Vintage Electric',
    description: 'Model of classic 70s vintage Rhodes tines with physical dampening filters.',
    icon: Activity,
    color: 'from-blue-500 to-blue-700',
    glowColor: 'shadow-blue-500/20'
  },
  {
    mode: InstrumentMode.SYNTH_PIANO,
    name: 'Jupiter Poly',
    category: 'Analog Synth',
    description: 'Analog polyphonic patch containing sub-generators and dual chorus waves.',
    icon: Zap,
    color: 'from-violet-500 to-violet-700',
    glowColor: 'shadow-violet-500/20'
  },
  {
    mode: InstrumentMode.ORGAN,
    name: 'B3 Tonewheel',
    category: 'Organ',
    description: 'Hammond drawbars mixture mapping 5th and 8th harmonics for rock leads.',
    icon: Layers,
    color: 'from-emerald-500 to-emerald-700',
    glowColor: 'shadow-emerald-500/20'
  },
  {
    mode: InstrumentMode.STRINGS,
    name: 'Orchestral Pad',
    category: 'Strings',
    description: 'Ensemble of detuned acoustic violas and cellos with slow attack swell.',
    icon: Waves,
    color: 'from-pink-500 to-pink-700',
    glowColor: 'shadow-pink-500/20'
  },
  {
    mode: InstrumentMode.BELL,
    name: 'Crystal Bell',
    category: 'Metallic FM',
    description: 'Metallic chime implementing inharmonic frequency ratios inside WASM DSP.',
    icon: Bell,
    color: 'from-indigo-500 to-indigo-700',
    glowColor: 'shadow-indigo-500/20'
  }
];

export default function AudioControls({
  currentInstrument,
  onSetInstrument,
  masterVol,
  onSetMasterVol,
  reverbLevel,
  onSetReverbLevel,
  delayLevel,
  onSetDelayLevel,
  octave,
  onSetOctave,
  transpose,
  onSetTranspose,
  sustainActive,
  onSetSustain
}: AudioControlsProps) {
  return (
    <div id="audio-settings-station" className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
      {/* Instrument List Panel */}
      <div className="lg:col-span-2 glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#00f2ff] to-transparent opacity-20" />
        
        <div>
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="text-sm font-light uppercase tracking-widest text-white flex items-center gap-2 font-display">
                <Music className="w-4 h-4 text-[#00f2ff]" />
                AUDIO PROFILES
              </h2>
              <p className="text-[9px] text-white/40 font-mono tracking-wider mt-1">C ENGINE EQUATION PRESETS COMPILED REAL-TIME</p>
            </div>
            <span className="bg-white/5 text-[#00f2ff] border border-white/5 text-[9px] font-mono px-2 py-1 rounded-md font-bold uppercase tracking-widest">
              WASM Synthesis
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-80 overflow-y-auto pr-1">
            {INSTRUMENT_LIST.map((inst) => {
              const isActive = currentInstrument === inst.mode;
              const IconComp = inst.icon;
              return (
                <button
                  id={`btn-select-preset-${inst.mode}`}
                  key={inst.mode}
                  onClick={() => onSetInstrument(inst.mode)}
                  className={`
                    group relative p-3 rounded-lg border flex gap-3 text-left transition-all duration-300 transform hover:scale-[1.01] cursor-pointer
                    ${isActive 
                      ? 'bg-white/10 border-[#00f2ff]/40 shadow-xl shadow-[#00f2ff]/5' 
                      : 'bg-white/5 border-white/5 hover:border-white/10 hover:bg-white/10'
                    }
                  `}
                >
                  <div className={`
                    p-2 rounded-lg transition-colors flex items-center justify-center h-fit
                    ${isActive ? 'bg-[#00f2ff]/10 text-[#00f2ff]' : 'bg-[#050506]/50 text-slate-400 group-hover:text-slate-200'}
                  `}>
                    <IconComp className="w-4 h-4" />
                  </div>

                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold tracking-tight text-xs ${isActive ? 'text-[#00f2ff]' : 'text-white'}`}>
                        {inst.name}
                      </span>
                      <span className="text-[8px] font-mono font-medium px-1.5 py-0.5 rounded bg-[#050506]/30 text-slate-500 border border-white/5 uppercase">
                        {inst.category}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 leading-normal">
                      {inst.description}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* DSP & Matrix FX Modulators Panel */}
      <div className="glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#7000ff] to-transparent opacity-20" />

        <div>
          <h2 className="text-sm font-light uppercase tracking-widest text-white flex items-center gap-2 font-display mb-1">
            <Settings className="w-4 h-4 text-[#7000ff]" />
            DSP MIX ROOM
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mb-5">LOW LEVEL RESISTANCE COEFFICIENTS</p>

          <div className="flex flex-col gap-4">
            {/* Master Gain Volume */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-mono uppercase text-slate-400">
                  MASTER GAIN
                </span>
                <span className="font-mono text-[#00f2ff] font-bold">
                  {Math.round(masterVol * 100)}%
                </span>
              </div>
              <input 
                id="rng-master-gain"
                type="range"
                min="0.0"
                max="1.0"
                step="0.02"
                value={masterVol}
                onChange={(e) => onSetMasterVol(parseFloat(e.target.value))}
                className="w-full accent-[#00f2ff] h-1 bg-[#050506] rounded border border-white/5 cursor-pointer"
              />
            </div>

            {/* Reverb Level */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-mono uppercase text-slate-400">
                  C-DSP REVERB LEVEL
                </span>
                <span className="font-mono text-[#a855f7] font-bold">
                  {Math.round(reverbLevel * 100)}%
                </span>
              </div>
              <input 
                id="rng-reverb-drywet"
                type="range"
                min="0.0"
                max="0.85"
                step="0.02"
                value={reverbLevel}
                onChange={(e) => onSetReverbLevel(parseFloat(e.target.value))}
                className="w-full accent-[#a855f7] h-1 bg-[#050506] rounded border border-white/5 cursor-pointer"
              />
            </div>

            {/* Delay Level */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center text-[11px]">
                <span className="font-mono uppercase text-slate-400">
                  WASM COHORT DELAY
                </span>
                <span className="font-mono text-pink-400 font-bold">
                  {Math.round(delayLevel * 100)}%
                </span>
              </div>
              <input 
                id="rng-delay-drywet"
                type="range"
                min="0.0"
                max="0.7"
                step="0.02"
                value={delayLevel}
                onChange={(e) => onSetDelayLevel(parseFloat(e.target.value))}
                className="w-full accent-pink-400 h-1 bg-[#050506] rounded border border-white/5 cursor-pointer"
              />
            </div>

            {/* Hardware Controls (Sustain pedal simulator) */}
            <div className="flex justify-between items-center gap-3 p-2.5 bg-white/5 border border-white/5 rounded-lg mt-1">
              <div className="flex flex-col">
                <span className="text-[10px] uppercase font-bold text-slate-300">Sustain Pedal</span>
                <span className="text-[8px] font-mono text-white/30 uppercase tracking-wide mt-0.5">Damper Ring Hold</span>
              </div>
              <button 
                id="btn-latch-sustain"
                onClick={() => onSetSustain(!sustainActive)}
                className={`
                  px-3 py-1.5 text-[9px] font-bold font-mono tracking-widest cursor-pointer rounded transition uppercase
                  ${sustainActive 
                    ? 'bg-[#10b981]/10 text-[#10b981] border border-[#10b981]/30 shadow-md' 
                    : 'bg-white/5 text-slate-400 border border-white/5 hover:border-white/10'
                  }
                `}
              >
                {sustainActive ? 'PEDAL ACTIVE' : 'PEDAL OFF'}
              </button>
            </div>
          </div>
        </div>

        {/* Global Pitch Matrices */}
        <div className="grid grid-cols-2 gap-3 border-t border-white/5 pt-4 mt-4">
          {/* Octave shift controls */}
          <div className="flex flex-col items-center gap-1.5 bg-white/5 border border-white/5 p-2 rounded-lg">
            <span className="text-[8px] font-mono font-bold text-white/40 uppercase tracking-widest">OCTAVE SHIFT</span>
            <div className="flex items-center gap-3">
              <button 
                id="btn-octave-decay"
                onClick={() => onSetOctave(Math.max(-3, octave - 1))}
                className="p-1 rounded bg-[#050506]/60 border border-white/5 hover:border-white/10 text-slate-350 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="text-xs font-bold font-mono text-[#00f2ff] w-4 text-center">
                {octave > 0 ? `+${octave}` : octave}
              </span>
              <button 
                id="btn-octave-boost"
                onClick={() => onSetOctave(Math.min(3, octave + 1))}
                className="p-1 rounded bg-[#050506]/60 border border-white/5 hover:border-white/10 text-slate-350 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Transpose Controls */}
          <div className="flex flex-col items-center gap-1.5 bg-white/5 border border-white/5 p-2 rounded-lg">
            <span className="text-[8px] font-mono font-bold text-white/40 uppercase tracking-widest">TRANSPOSE</span>
            <div className="flex items-center gap-3">
              <button 
                id="btn-transpose-down"
                onClick={() => onSetTranspose(Math.max(-12, transpose - 1))}
                className="p-1 rounded bg-[#050506]/60 border border-white/5 hover:border-white/10 text-slate-350 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="text-xs font-bold font-mono text-[#c084fc] w-4 text-center">
                {transpose > 0 ? `+${transpose}` : transpose}
              </span>
              <button 
                id="btn-transpose-up"
                onClick={() => onSetTranspose(Math.min(12, transpose + 1))}
                className="p-1 rounded bg-[#050506]/60 border border-white/5 hover:border-white/10 text-slate-350 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
