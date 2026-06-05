import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Sliders, Volume2, Maximize2, Minimize2 } from 'lucide-react';
import { motion } from 'motion/react';
import { PianoKey } from '../types';

interface PianoKeyboardProps {
  activeNotes: Set<number>;
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
  octaveOffset: number;
}

// Map MIDI note numbers (21 to 108) to key structure details
const getPianoKeys = (): PianoKey[] => {
  const keys: PianoKey[] = [];
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  
  // Custom keyboard shortcuts map around standard C4/C5 pitch region
  const SHORTCUT_MAP: Record<number, string> = {
    // Octave 3 (Bass helper)
    48: 'q', 49: '2', 50: 'w', 51: '3', 52: 'e', 53: 'r', 54: '5', 55: 't', 56: '6', 57: 'y', 58: '7', 59: 'u',
    // Octave 4 (Middle C)
    60: 'a', 61: 'w', 62: 's', 63: 'e', 64: 'd', 65: 'f', 66: 't', 67: 'g', 68: 'y', 69: 'h', 70: 'u', 71: 'j',
    // Octave 5 (Treble)
    72: 'k', 73: 'o', 74: 'l', 75: 'p', 76: ';', 77: "'", 78: '[', 79: 'z', 80: ']', 81: 'x', 82: '9', 83: 'c',
    84: 'v', 85: 'b', 86: 'n', 87: 'm'
  };

  for (let note = 21; note <= 108; note++) {
    const nameIndex = note % 12;
    const name = NOTE_NAMES[nameIndex];
    const octave = Math.floor(note / 12) - 1;
    const type = name.includes('#') ? 'black' : 'white';
    
    keys.push({
      note,
      name: `${name}${octave}`,
      type,
      keyboardShortcut: SHORTCUT_MAP[note] || '',
      isPressed: false,
      velocity: 0.8
    });
  }
  
  return keys;
};

export default function PianoKeyboard({ activeNotes, onNoteOn, onNoteOff, octaveOffset }: PianoKeyboardProps) {
  const [keys, setKeys] = useState<PianoKey[]>(getPianoKeys());
  const [keySizeIndex, setKeySizeIndex] = useState(2); // Zoom scaling level [1: dense, 2: comfortable, 3: widescreen]
  const [velocity, setVelocity] = useState(0.85);
  
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isMouseDown = useRef(false);
  const lastActiveNote = useRef<number | null>(null);

  // Keyboard sizes classes mapping
  const keyWidthClasses = ["w-8 md:w-10 h-32 md:h-44", "w-11 md:w-14 h-40 md:h-56", "w-16 md:w-20 h-48 md:h-64"];
  const blackWidthClasses = ["w-5 h-20", "w-7 h-28", "w-10 h-36"];
  const blackLeftShift = ["-ml-2.5", "-ml-3.5", "-ml-5"];
  const blackRightMargin = ["-mr-2.5", "-mr-3.5", "-mr-5"];

  useEffect(() => {
    // Set up Global mouse release bounds
    const handleMouseUpGlobal = () => {
      isMouseDown.current = false;
      if (lastActiveNote.current !== null) {
        onNoteOff(lastActiveNote.current);
        lastActiveNote.current = null;
      }
    };
    
    window.addEventListener('mouseup', handleMouseUpGlobal);
    return () => {
      window.removeEventListener('mouseup', handleMouseUpGlobal);
    };
  }, [onNoteOff]);

  // Handle scroll arrows
  const handleScroll = (direction: 'left' | 'right') => {
    if (!scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    const scrollAmount = direction === 'left' ? -350 : 350;
    container.scrollBy({ left: scrollAmount, behavior: 'smooth' });
  };

  // Center keyboard scroll around Middle-C (Note 60, approximately index 39)
  useEffect(() => {
    if (!scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    
    // Slight delayed timeout to wait for layouts rendering
    setTimeout(() => {
      const middleCKey = container.querySelector('[data-note="60"]');
      if (middleCKey) {
        const offsetLeft = (middleCKey as HTMLElement).offsetLeft;
        const containerWidth = container.clientWidth;
        container.scrollLeft = offsetLeft - containerWidth / 2;
      }
    }, 150);
  }, []);

  // Handle note pressed by Mouse Click & Drag behavior analogous to DAW piano rolls
  const handleKeyPress = (note: number) => {
    isMouseDown.current = true;
    lastActiveNote.current = note;
    onNoteOn(note, velocity);
  };

  const handleKeyEnter = (note: number) => {
    if (isMouseDown.current && lastActiveNote.current !== note) {
      if (lastActiveNote.current !== null) {
        onNoteOff(lastActiveNote.current);
      }
      lastActiveNote.current = note;
      onNoteOn(note, velocity);
    }
  };

  const handleKeyLeave = (note: number) => {
    if (isMouseDown.current && lastActiveNote.current === note) {
      onNoteOff(note);
      lastActiveNote.current = null;
    }
  };

  return (
    <div id="keyboard-station" className="flex flex-col w-full glass rounded-xl p-5 shadow-2xl relative overflow-hidden">
      {/* Visual top bar glow panel */}
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#00f2ff] to-transparent opacity-20" />

      {/* Control Strip */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-5">
        <div>
          <h2 className="text-sm font-light uppercase tracking-widest text-white flex items-center gap-2 font-display">
            <Volume2 className="w-4 h-4 text-[#00f2ff]" />
            88-KEY CONSOLE BED
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mt-1">SCROLL OR SLIDE MOUSE TO DRAW CHORDS AND ARPEGGIOS</p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Velocity slider */}
          <div className="flex items-center gap-2 bg-white/5 border border-white/5 px-2.5 py-1 rounded-lg">
            <Sliders className="w-3.5 h-3.5 text-[#00f2ff]" />
            <span className="text-[9px] font-mono font-medium text-slate-400 uppercase">VEL</span>
            <input 
              id="rng-keyboard-velocity"
              type="range" 
              min="0.1" 
              max="1.0" 
              step="0.05"
              value={velocity}
              onChange={(e) => setVelocity(parseFloat(e.target.value))}
              className="w-16 md:w-20 accent-[#00f2ff] h-1 bg-[#050506] rounded border border-white/5 cursor-pointer"
            />
            <span className="text-[10px] font-mono text-[#00f2ff] font-bold min-w-[24px] text-right">
              {Math.round(velocity * 127)}
            </span>
          </div>

          {/* Zoom scaling buttons */}
          <div className="flex items-center bg-white/5 border border-white/5 rounded-lg overflow-hidden p-0.5">
            <button 
              id="btn-zoom-dense"
              onClick={() => setKeySizeIndex(0)} 
              className={`p-1 rounded-md cursor-pointer transition ${keySizeIndex === 0 ? 'bg-white/10 text-[#00f2ff] shadow-[0_0_8px_rgba(0,242,255,0.2)]' : 'text-slate-500 hover:text-slate-300'}`}
              title="Dense Layout"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <button 
              id="btn-zoom-comfortable"
              onClick={() => setKeySizeIndex(1)} 
              className={`p-1.5 rounded-md cursor-pointer transition ${keySizeIndex === 1 ? 'bg-white/10 text-[#00f2ff] shadow-[0_0_8px_rgba(0,242,255,0.2)]' : 'text-slate-500 hover:text-slate-300'}`}
              title="Comfortable Layout"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Scrolling controls */}
          <div className="flex items-center bg-white/5 border border-white/5 rounded-lg p-0.5">
            <button 
              id="btn-scroll-key-left"
              onClick={() => handleScroll('left')} 
              className="p-1 px-1.5 text-slate-400 hover:text-slate-200 transition hover:bg-white/5 rounded-md cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-[9px] font-mono text-slate-500 uppercase px-1">Scroll</span>
            <button 
              id="btn-scroll-key-right"
              onClick={() => handleScroll('right')} 
              className="p-1 px-1.5 text-slate-400 hover:text-slate-200 transition hover:bg-white/5 rounded-md cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Piano Keybed Roll */}
      <div 
        ref={scrollContainerRef}
        id="piano-keybed-scroll"
        className="w-full overflow-x-auto relative flex pb-4 rounded-lg select-none"
        style={{ scrollBehavior: 'auto' }}
      >
        <div className="flex flex-row relative min-w-max">
          {keys.map((key) => {
            const isNoteActive = activeNotes.has(key.note);
            
            if (key.type === 'white') {
              return (
                <div
                  key={key.note}
                  data-note={key.note}
                  onMouseDown={() => handleKeyPress(key.note)}
                  onMouseEnter={() => handleKeyEnter(key.note)}
                  onMouseLeave={() => handleKeyLeave(key.note)}
                  className={`
                    relative bg-gradient-to-b from-[#eee] to-[#fff] hover:to-slate-100 border-r border-[#000]/10 rounded-b-md flex flex-col justify-end items-center pb-3 cursor-pointer select-none transition-all duration-75
                    ${keyWidthClasses[keySizeIndex]}
                    ${isNoteActive 
                      ? 'bg-gradient-to-b from-[#00f2ff]/30 to-[#fff] border-t-2 border-[#00f2ff] border-x border-[#00f2ff]/30 shadow-[0_-15px_30px_rgba(0,242,255,0.24)] pt-3 translate-y-[2px]' 
                      : 'shadow-md border-b-[4px] border-b-slate-350'
                    }
                  `}
                >
                  {/* Subtle wood shadow top of key representing piano body shadow limit */}
                  <div className="absolute top-0 inset-x-0 h-4 bg-gradient-to-b from-black/20 to-transparent opacity-35" />
                  
                  {/* Key Label details */}
                  <div className={`pointer-events-none flex flex-col items-center select-none ${isNoteActive ? 'text-[#00f2ff] font-bold animate-pulse' : 'text-slate-400'}`}>
                    <span className="text-[8px] font-mono font-medium">{key.keyboardShortcut.toUpperCase()}</span>
                    <span className="text-[8px] font-semibold">{key.name}</span>
                  </div>
                </div>
              );
            } else {
              // Black keys rendering floated relative on top spacing of white key divisions
              return (
                <div
                  key={key.note}
                  data-note={key.note}
                  onMouseDown={() => handleKeyPress(key.note)}
                  onMouseEnter={() => handleKeyEnter(key.note)}
                  onMouseLeave={() => handleKeyLeave(key.note)}
                  className={`
                    relative z-10 bg-gradient-to-b from-[#333] to-[#000] hover:from-[#444] hover:to-[#050506] border-x border-b border-black rounded-b-sm flex flex-col justify-end items-center pb-2 cursor-pointer select-none transition-all duration-75
                    ${blackWidthClasses[keySizeIndex]}
                    ${blackLeftShift[keySizeIndex]}
                    ${blackRightMargin[keySizeIndex]}
                    ${isNoteActive 
                      ? 'bg-gradient-to-b from-[#7000ff]/50 to-[#000] shadow-[0_-15px_35px_rgba(112,0,255,0.35)] border-b-[#7000ff]/80 border-x-[#7000ff]/40 translate-y-[2px]' 
                      : 'shadow-lg border-b-[6px] border-b-[#050506]'
                    }
                  `}
                >
                  {/* Plastic glare reflections on black keys standard to expensive hardware keybeds */}
                  <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-b from-white/10 to-transparent opacity-40 rounded-t-sm" />
                  
                  <div className={`pointer-events-none flex flex-col items-center select-none ${isNoteActive ? 'text-purple-300 font-bold' : 'text-slate-600'}`}>
                    <span className="text-[7.5px] font-mono font-medium mb-0.5">{key.keyboardShortcut.toUpperCase()}</span>
                    <span className="text-[7.5px] font-semibold">{key.name}</span>
                  </div>
                </div>
              );
            }
          })}
        </div>
      </div>
    </div>
  );
}
