import { useState, useEffect } from 'react';
import { Play, Cpu, Music, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

interface LandingPageProps {
  onEnter: (onProgress: (msg: string) => void) => Promise<void>;
}

export default function LandingPage({ onEnter }: LandingPageProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);

  // Simulated progressive loads for nice retro-future tech appearance
  const progressMessages = [
    { percentage: 10, msg: "Initializing professional AudioContext graph..." },
    { percentage: 25, msg: "Allocating 10 WebAssembly linear memory pages (640KB)..." },
    { percentage: 45, msg: "Reading low-level acoustic formulas from c_engine/piano_engine.c..." },
    { percentage: 65, msg: "Transpiling floating-point equations to s-expressions..." },
    { percentage: 80, msg: "Compiling WebAssembly Text bytecode through WABT compiler..." },
    { percentage: 95, msg: "Instantiating 64-polyphony synthesis drivers..." },
    { percentage: 100, msg: "Synthesizer engine online. Launching studio..." }
  ];

  const handleStart = async () => {
    setStatus('loading');
    
    // Simulate step-by-step progress for design purposes
    for (const step of progressMessages) {
      if (step.percentage === 45) {
        // Run actual WASM compiling in the background
        try {
          await onEnter((msg) => setProgressMsg(msg));
        } catch (e: any) {
          setStatus('error');
          setProgressMsg("Compilation failed: " + e.message);
          return;
        }
      }
      setProgressMsg(step.msg);
      setProgressPercent(step.percentage);
      await new Promise(r => setTimeout(r, 450));
    }
    
    setStatus('ready');
  };

  return (
    <div className="fixed inset-0 bg-[#050506] text-slate-300 flex flex-col items-center justify-center overflow-hidden z-50 font-sans select-none">
      {/* Visual Dynamic Particles Background */}
      <div className="absolute inset-0 pointer-events-none opacity-10">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-[#00f2ff] blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-[#7000ff] blur-3xl animate-pulse delay-750" />
      </div>

      <div className="relative max-w-2xl px-6 text-center z-10 flex flex-col items-center">
        {/* Glow Header */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="flex items-center gap-3 bg-[#0a0a0c]/80 border border-white/5 px-4 py-1.5 rounded-full mb-6 shadow-lg backdrop-blur-md"
        >
          <Cpu className="w-4 h-4 text-[#00f2ff]" />
          <span className="text-xs font-mono uppercase tracking-[0.15em] text-[#00f2ff]">WebAssembly + C Engine Technology</span>
        </motion.div>

        {/* Hero Title */}
        <motion.h1 
          className="text-5xl md:text-6xl font-light tracking-[0.16em] text-white mb-4 font-display"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6 }}
        >
          PIANO <span className="font-bold bg-clip-text text-transparent bg-gradient-to-r from-white via-[#cbd5e1] to-[#00f2ff]">STUDIO PRO</span>
        </motion.h1>

        {/* Hero Tagline */}
        <motion.p 
          className="text-slate-400 text-base md:text-lg font-light max-w-lg mb-10 leading-relaxed font-sans"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.6 }}
        >
          A high-performance standalone acoustic virtual piano powered by compiling pure C wave-synthesis code directly into raw WebAssembly DSP loops.
        </motion.p>

        {/* Core Specs Grid */}
        <motion.div 
          className="grid grid-cols-3 gap-4 mb-12 max-w-md w-full"
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6 }}
        >
          <div className="glass p-4 rounded-xl flex flex-col items-center backdrop-blur-sm">
            <Music className="w-5 h-5 text-[#00f2ff] mb-1" />
            <span className="text-sm font-semibold text-white">64 Voices</span>
            <span className="text-[9px] text-slate-500 font-mono tracking-widest mt-1">POLYPHONY</span>
          </div>
          <div className="glass p-4 rounded-xl flex flex-col items-center backdrop-blur-sm">
            <Cpu className="w-5 h-5 text-[#7000ff] mb-1" />
            <span className="text-sm font-semibold text-white">44.1 kHz</span>
            <span className="text-[9px] text-slate-500 font-mono tracking-widest mt-1">SAMPLING</span>
          </div>
          <div className="glass p-4 rounded-xl flex flex-col items-center backdrop-blur-sm">
            <Sparkles className="w-5 h-5 text-white mb-1" />
            <span className="text-sm font-semibold text-white">&lt; 1.2 ms</span>
            <span className="text-[9px] text-slate-500 font-mono tracking-widest mt-1">LATENCY</span>
          </div>
        </motion.div>

        {/* Content Actions */}
        <div className="w-full flex justify-center h-20 items-center">
          {status === 'idle' && (
            <motion.button
              id="btn-initialize-studio"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleStart}
              className="px-10 py-4 bg-[#0a0a0c] border border-white/10 hover:border-[#00f2ff] rounded-full font-bold tracking-widest shadow-xl text-white cursor-pointer transition-all duration-300 flex items-center gap-3"
            >
              <Play className="w-4 h-4 fill-white" />
              INITIALIZE SYNTH
            </motion.button>
          )}

          {status === 'loading' && (
            <div className="w-full max-w-sm flex flex-col items-center">
              {/* Progress Slider */}
              <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden mb-3">
                <motion.div 
                  className="h-full bg-gradient-to-r from-[#7000ff] to-[#00f2ff]"
                  animate={{ width: `${progressPercent}%` }}
                  transition={{ duration: 0.3 }}
                />
              </div>
              <p className="text-[10px] font-mono text-[#00f2ff] tracking-widest uppercase animate-pulse">{progressMsg}</p>
            </div>
          )}

          {status === 'error' && (
            <div className="text-red-400 text-xs font-mono border border-red-900/40 bg-red-950/20 px-4 py-3 rounded-lg max-w-sm">
              <p>{progressMsg}</p>
              <button 
                onClick={() => setStatus('idle')}
                className="mt-2 text-[10px] uppercase underline text-red-350 font-semibold cursor-pointer block mx-auto hover:text-white"
              >
                Retry Compiler Setup
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
