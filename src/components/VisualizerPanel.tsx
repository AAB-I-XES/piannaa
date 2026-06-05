import { useEffect, useRef, useState } from 'react';
import { Eye, Flame, ShieldAlert, Sparkles, Sliders } from 'lucide-react';
import { VisualizerSettings } from '../types';

interface VisualizerPanelProps {
  getAnalyser: () => AnalyserNode | null;
  activeVoiceCount: number;
}

export default function VisualizerPanel({ getAnalyser, activeVoiceCount }: VisualizerPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  
  // Visualizer configurations state
  const [settings, setSettings] = useState<VisualizerSettings>({
    mode: 'particles',
    sensitivity: 1.2,
    colorTheme: 'neon-cyan'
  });

  // Particle tracker array
  const particlesRef = useRef<Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: string;
    life: number;
    maxLife: number;
  }>>([]);

  const themeColorsMap = {
    'neon-cyan': { primary: '#00f2ff', secondary: '#7000ff', background: 'rgba(5, 5, 6, 0.2)' },
    'amber-fire': { primary: '#fb923c', secondary: '#ef4444', background: 'rgba(5, 5, 6, 0.2)' },
    'emerald-zen': { primary: '#10b981', secondary: '#6366f1', background: 'rgba(5, 5, 6, 0.2)' },
    'sunset-pink': { primary: '#ec4899', secondary: '#a855f7', background: 'rgba(5, 5, 6, 0.2)' }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle canvas resizing fluidly
    const resizeObserver = new ResizeObserver(() => {
      canvas.width = canvas.parentElement?.clientWidth || 500;
      canvas.height = canvas.parentElement?.clientHeight || 200;
    });
    
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    // Capture buffers for Analyser extraction
    const analyser = getAnalyser();
    const bufferLength = analyser ? analyser.frequencyBinCount : 256;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationFrameRef.current = requestAnimationFrame(draw);

      const width = canvas.width;
      const height = canvas.height;
      const themeColors = themeColorsMap[settings.colorTheme];

      // Draw background
      // Subtle transparent canvas trails for gorgeous glowing motion blur!
      ctx.fillStyle = 'rgba(5, 5, 6, 0.16)';
      ctx.fillRect(0, 0, width, height);

      // Check if sound module is playing
      if (analyser) {
        if (settings.mode === 'waveform') {
          // --- TIME DOMAIN REAL OSCILLOSCOPE ---
          analyser.getByteTimeDomainData(dataArray);

          ctx.lineWidth = 2.5;
          ctx.strokeStyle = themeColors.primary;
          
          // Outer glow effect
          ctx.shadowBlur = 12;
          ctx.shadowColor = themeColors.primary;

          ctx.beginPath();
          const sliceWidth = width / bufferLength;
          let x = 0;

          for (let i = 0; i < bufferLength; i++) {
            // normalization [0, 255] to [-1, 1], scaled by sensitivity
            const v = (dataArray[i] / 128.0) - 1.0;
            const y = (v * settings.sensitivity * height / 2.2) + (height / 2);

            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              ctx.lineTo(x, y);
            }

            x += sliceWidth;
          }

          ctx.lineTo(width, height / 2);
          ctx.stroke();
          ctx.shadowBlur = 0; // reset
        } 
        else if (settings.mode === 'spectrum') {
          // --- FREQUENCY DOMAIN METRIC FFT BAR GRIDS ---
          analyser.getByteFrequencyData(dataArray);

          const barWidth = (width / (bufferLength * 0.6)) * 1.5;
          let barHeight;
          let x = 0;

          ctx.shadowBlur = 0;

          for (let i = 0; i < bufferLength * 0.6; i++) {
            // scale frequency value by sensitivity
            const val = dataArray[i];
            barHeight = (val / 255.0) * height * settings.sensitivity * 0.95;

            // Gradient fill per bento frequency column bar
            const grad = ctx.createLinearGradient(x, height, x, height - barHeight);
            grad.addColorStop(0, themeColors.secondary);
            grad.addColorStop(1, themeColors.primary);

            ctx.fillStyle = grad;
            ctx.fillRect(x, height - barHeight, barWidth - 2.5, barHeight);

            // Subtle neon peak dot
            if (barHeight > 5) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(x, height - barHeight - 2, barWidth - 2.5, 2);
            }

            x += barWidth;
          }
        } 
        else {
          // --- REACTIVE GLOW PARTICLE FIELDS ---
          analyser.getByteFrequencyData(dataArray);

          // Get mean volume amplitudes to spawn dots physical velocity
          let averageAmp = 0;
          for (let i = 0; i < 64; i++) averageAmp += dataArray[i];
          averageAmp /= 64.0;

          // Spawn floating particles proportional to audio amplitude
          if (averageAmp > 20 && particlesRef.current.length < 80) {
            const spawnCount = Math.floor(averageAmp / 40) + 1;
            for (let k = 0; k < spawnCount; k++) {
              particlesRef.current.push({
                x: Math.random() * width,
                y: height - 10,
                vx: (Math.random() - 0.5) * 3,
                vy: -(Math.random() * 3 + 1) * (averageAmp / 45),
                radius: Math.random() * averageAmp * 0.08 + 2.0,
                color: Math.random() > 0.4 ? themeColors.primary : themeColors.secondary,
                life: 0,
                maxLife: Math.random() * 80 + 40
              });
            }
          }

          // Loop update Particles
          for (let i = particlesRef.current.length - 1; i >= 0; i--) {
            const p = particlesRef.current[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life++;

            // Draw glowing circles
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.shadowBlur = p.radius * 2;
            ctx.shadowColor = p.color;
            
            // Apply simple alpha opacity fade out based on longevity
            const alpha = 1.0 - (p.life / p.maxLife);
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.fill();
            ctx.globalAlpha = 1.0; // restore
            ctx.shadowBlur = 0;

            if (p.life >= p.maxLife || p.y < 0 || p.x < 0 || p.x > width) {
              particlesRef.current.splice(i, 1);
            }
          }
        }
      } else {
        // Fallback drawing if audio is muted or inactive
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.font = '11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText("DSP ENGINE OFFLINE | WAITING FOR INPUT KEYS...", width / 2, height / 2);
      }
    };

    draw();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      resizeObserver.disconnect();
    };
  }, [settings, getAnalyser]);

  const toggleTheme = () => {
    const keys = Object.keys(themeColorsMap) as Array<keyof typeof themeColorsMap>;
    const currentIdx = keys.indexOf(settings.colorTheme);
    const nextIdx = (currentIdx + 1) % keys.length;
    setSettings(prev => ({ ...prev, colorTheme: keys[nextIdx] }));
  };

  return (
    <div id="visualizer-station" className="flex flex-col glass rounded-xl p-5 shadow-2xl relative overflow-hidden h-full min-h-[300px]">
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#00f2ff] to-transparent opacity-20" />

      {/* Visualizer header controls */}
      <div className="flex justify-between items-center mb-4">
        <div>
          <h2 className="text-sm font-light uppercase tracking-widest text-white flex items-center gap-2 font-display">
            <Eye className="w-4 h-4 text-[#00f2ff]" />
            WASM OSCILLOSCOPE
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mt-1">REAL-TIME FFT PRESSURE MATRIX</p>
        </div>

        <div className="flex gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
          <button 
            id="btn-vis-mode-particles"
            onClick={() => setSettings(prev => ({ ...prev, mode: 'particles' }))}
            className={`px-2 py-0.5 text-[9px] font-bold font-mono tracking-wider cursor-pointer rounded transition uppercase ${settings.mode === 'particles' ? 'bg-white/10 text-[#00f2ff] shadow-[0_0_8px_rgba(0,242,255,0.2)]' : 'text-slate-400 hover:text-slate-200'}`}
          >
            PARTICLES
          </button>
          <button 
            id="btn-vis-mode-waveform"
            onClick={() => setSettings(prev => ({ ...prev, mode: 'waveform' }))}
            className={`px-2 py-0.5 text-[9px] font-bold font-mono tracking-wider cursor-pointer rounded transition uppercase ${settings.mode === 'waveform' ? 'bg-white/10 text-[#00f2ff] shadow-[0_0_8px_rgba(0,242,255,0.2)]' : 'text-slate-400 hover:text-slate-200'}`}
          >
            WAVE
          </button>
          <button 
            id="btn-vis-mode-spectrum"
            onClick={() => setSettings(prev => ({ ...prev, mode: 'spectrum' }))}
            className={`px-2 py-0.5 text-[9px] font-bold font-mono tracking-wider cursor-pointer rounded transition uppercase ${settings.mode === 'spectrum' ? 'bg-white/10 text-[#00f2ff] shadow-[0_0_8px_rgba(0,242,255,0.2)]' : 'text-slate-400 hover:text-slate-200'}`}
          >
            FFT
          </button>
        </div>
      </div>

      {/* Canvas Screen */}
      <div className="flex-grow bg-[#050506]/40 rounded-xl relative border border-white/5 overflow-hidden flex items-center justify-center min-h-[160px]">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
        
        {/* Dynamic active voices display overlay */}
        <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#0a0a0c]/90 border border-white/5 px-2 py-1 rounded-md text-[9px] font-mono text-[#00f2ff] shadow backdrop-blur font-semibold tracking-wider cursor-default">
          <Sparkles className="w-3 h-3 text-[#00f2ff] animate-pulse" />
          VOICES: {activeVoiceCount}
        </div>
      </div>

      {/* Footer adjustments */}
      <div className="flex justify-between items-center mt-4 pt-4 border-t border-white/5">
        <div className="flex items-center gap-2">
          <button 
            id="btn-change-vis-theme"
            onClick={toggleTheme}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 border border-white/5 hover:border-white/10 text-[9px] font-bold font-mono tracking-wider rounded-lg text-slate-300 hover:text-white cursor-pointer transition uppercase"
          >
            <Flame className="w-3.5 h-3.5 text-orange-400" />
            THEME: {settings.colorTheme.replace('-', ' ')}
          </button>
        </div>

        {/* Sensitivity Adjustment */}
        <div className="flex items-center gap-2 text-slate-500">
          <Sliders className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-[9px] font-mono font-bold uppercase tracking-wider">GAIN:</span>
          <input 
            id="rng-visualizer-sensitivity"
            type="range"
            min="0.4"
            max="2.5"
            step="0.1"
            value={settings.sensitivity}
            onChange={(e) => setSettings(prev => ({ ...prev, sensitivity: parseFloat(e.target.value) }))}
            className="w-16 md:w-20 accent-[#00f2ff] h-1 bg-[#050506] rounded border border-white/5 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
}
