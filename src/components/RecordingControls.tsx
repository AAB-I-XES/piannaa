import React, { useState, useEffect, useRef } from 'react';
import { Circle, Square, Play, Percent, CloudDownload, Calendar, Trash2, Clock, VolumeX, Volume2 } from 'lucide-react';
import { Recording } from '../types';

interface RecordingControlsProps {
  isRecording: boolean;
  onStartRecording: () => void;
  onStopRecording: (title: string) => Recording | null;
  isPlaying: boolean;
  onPlayRecording: (rec: Recording, onComplete: () => void) => void;
  onStopPlayback: () => void;
  exportToWav: (rec: Recording, onProgress: (p: number) => void) => Promise<Blob>;
  bpm: number;
  onSetBpm: (bpm: number) => void;
  metronomeActive: boolean;
  onToggleMetronome: () => void;
}

export default function RecordingControls({
  isRecording,
  onStartRecording,
  onStopRecording,
  isPlaying,
  onPlayRecording,
  onStopPlayback,
  exportToWav,
  bpm,
  onSetBpm,
  metronomeActive,
  onToggleMetronome
}: RecordingControlsProps) {
  const [recordingsList, setRecordingsList] = useState<Recording[]>([]);
  const [recordingTitle, setRecordingTitle] = useState('My Performance');
  const [activePlaybackId, setActivePlaybackId] = useState<string | null>(null);

  // Exporter progress tracking
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState(0);

  // Recording stopwatch timer
  const [stopwatchMs, setStopwatchMs] = useState(0);
  const stopwatchIntervalRef = useRef<number | null>(null);

  // Setup stopwatch counter if recording starts
  useEffect(() => {
    if (isRecording) {
      setStopwatchMs(0);
      const start = Date.now();
      stopwatchIntervalRef.current = window.setInterval(() => {
        setStopwatchMs(Date.now() - start);
      }, 31);
    } else {
      if (stopwatchIntervalRef.current) {
        clearInterval(stopwatchIntervalRef.current);
        stopwatchIntervalRef.current = null;
      }
    }
    return () => {
      if (stopwatchIntervalRef.current) clearInterval(stopwatchIntervalRef.current);
    };
  }, [isRecording]);

  const handleStopRecording = () => {
    const defaultTitle = recordingTitle.trim() || 'My Performance';
    const rec = onStopRecording(defaultTitle);
    if (rec) {
      setRecordingsList(prev => [rec, ...prev]);
    }
  };

  const deleteRecording = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (activePlaybackId === id) {
      onStopPlayback();
      setActivePlaybackId(null);
    }
    setRecordingsList(prev => prev.filter(r => r.id !== id));
  };

  const handlePlayToggle = (rec: Recording) => {
    if (activePlaybackId === rec.id) {
      onStopPlayback();
      setActivePlaybackId(null);
    } else {
      setActivePlaybackId(rec.id);
      onPlayRecording(rec, () => {
        setActivePlaybackId(null);
      });
    }
  };

  const handleWavExportClick = async (rec: Recording, e: React.MouseEvent) => {
    e.stopPropagation();
    if (exportingId) return; // wait for previous to complete
    
    setExportingId(rec.id);
    setExportProgress(0);

    try {
      const blob = await exportToWav(rec, (percent) => {
        setExportProgress(percent);
      });

      // Trigger standard browser download
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${rec.title.replace(/\s+/g, '_')}_piano_export.wav`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("WAV Offline Render compilation failed!", e);
    } finally {
      setExportingId(null);
    }
  };

  // Human-readable milliseconds formatter (MM:SS.CC)
  const formatTimeStr = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    const centis = Math.floor((ms % 1000) / 10);
    
    const padStr = (num: number) => num.toString().padStart(2, '0');
    return `${padStr(mins)}:${padStr(secs)}.${padStr(centis)}`;
  };

  return (
    <div id="recording-station" className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
      {/* Tape Deck Recorder panel */}
      <div className="glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#ef4444] to-transparent opacity-20" />

        <div>
          <h2 className="text-sm font-light uppercase tracking-widest text-[#ef4444] flex items-center gap-2 font-display mb-1">
            <Volume2 className="w-4 h-4 text-[#ef4444]" />
            STUDIO TAPE DECK
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mb-5">CAPTURE INTEGRATED STEREO PERFORMANCE DATA</p>

          <div className="flex flex-col gap-4 bg-white/5 p-4 rounded-lg border border-white/5">
            {/* Stopwatch LED display */}
            <div className="text-center font-mono tracking-widest">
              <span className={`text-2xl font-bold ${isRecording ? 'text-red-500 animate-pulse' : 'text-slate-400'}`}>
                {formatTimeStr(stopwatchMs)}
              </span>
              <p className="text-[8px] text-white/30 tracking-wider mt-1 font-mono">RECORD ELAPSED TIME</p>
            </div>

            <div className="flex flex-col gap-2 pt-3 border-t border-white/5">
              <span className="text-[8px] font-mono font-bold text-slate-500 uppercase">Track Name</span>
              <input 
                id="txt-track-name"
                disabled={isRecording}
                type="text"
                placeholder="My Performance"
                value={recordingTitle}
                onChange={(e) => setRecordingTitle(e.target.value)}
                className="w-full text-xs font-semibold px-2.5 py-1.5 bg-[#050506]/45 rounded border border-white/5 focus:border-[#00f2ff]/30 outline-none text-slate-200 disabled:opacity-40"
              />
            </div>
          </div>
        </div>

        {/* Action triggers */}
        <div className="flex gap-3 justify-center mt-6">
          {!isRecording ? (
            <button 
              id="btn-start-record"
              onClick={onStartRecording}
              className="flex-grow flex items-center justify-center gap-2 px-4 py-2.5 bg-red-950/20 border border-red-500/30 hover:border-red-500 text-red-400 font-bold text-xs tracking-tight rounded-lg cursor-pointer hover:bg-red-500/10 transition"
            >
              <Circle className="w-3.5 h-3.5 fill-red-400/80" />
              START RECORDING
            </button>
          ) : (
            <button 
              id="btn-stop-record"
              onClick={handleStopRecording}
              className="flex-grow flex items-center justify-center gap-2 px-4 py-2.5 bg-red-700 hover:bg-red-600 text-white font-bold text-xs tracking-tight rounded-lg cursor-pointer shadow-lg transition"
            >
              <Square className="w-3.5 h-3.5 fill-white" />
              STOP RECORDING
            </button>
          )}
        </div>
      </div>

      {/* Clock Metronome settings */}
      <div className="glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#f59e0b] to-transparent opacity-20" />

        <div>
          <h2 className="text-sm font-light uppercase tracking-widest text-[#f59e0b] flex items-center gap-2 mb-1 font-display">
            <Clock className="w-4 h-4 text-[#f59e0b]" />
            TEMPO METRONOME
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mb-5 font-mono">REAL-TIME BEAT PLUCK GENERATOR</p>

          <div className="flex flex-col gap-6 bg-white/5 p-4 rounded-lg border border-white/5">
            {/* BPM slider */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <span className="text-[8px] font-mono font-bold text-slate-400 uppercase">Tempo (BPM)</span>
                <span className="text-base font-bold font-mono text-[#f59e0b]">{bpm}</span>
              </div>
              <input 
                id="rng-tempo-bpm"
                type="range"
                min="40"
                max="240"
                step="1"
                value={bpm}
                onChange={(e) => onSetBpm(parseInt(e.target.value))}
                className="w-full accent-[#f59e0b] h-1 bg-[#050506] rounded border border-white/5 cursor-pointer"
              />
            </div>

            {/* Metronome togglers */}
            <div className="flex justify-between items-center bg-[#050506]/30 p-2 rounded-lg border border-white/5">
              <div className="flex items-center gap-2">
                {metronomeActive ? (
                  <Volume2 className="w-4 h-4 text-[#10b981]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <span className="text-xs font-semibold text-slate-300">Tempo Clicker</span>
              </div>
              <button 
                id="btn-toggle-metronome"
                onClick={onToggleMetronome}
                className={`
                  px-3 py-1 text-[9px] font-mono font-bold tracking-tight cursor-pointer rounded border transition uppercase
                  ${metronomeActive 
                    ? 'bg-[#10b981]/15 text-[#10b981] border-[#10b981]/40' 
                    : 'bg-white/5 text-slate-500 border-white/5 hover:border-white/10 hover:text-slate-350'
                  }
                `}
              >
                {metronomeActive ? 'ACTIVE' : 'MUTED'}
              </button>
            </div>
          </div>
        </div>

        <p className="text-[9px] text-white/30 font-mono text-center leading-relaxed mt-4">
          Metronome uses direct acoustic synthesizer triggers to guarantee 100% time correlation accuracy.
        </p>
      </div>

      {/* Recorded library list */}
      <div className="glass rounded-xl p-5 shadow-2xl relative flex flex-col justify-between overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#00f2ff] to-transparent opacity-20" />

        <div className="flex flex-col h-full">
          <h2 className="text-sm font-light uppercase tracking-widest text-[#00f2ff] flex items-center gap-2 mb-1 font-display">
            <Volume2 className="w-4 h-4 text-[#00f2ff]" />
            PERFORMANCE DECK
          </h2>
          <p className="text-[9px] text-white/40 font-mono tracking-wider mb-4">RECORDED AUDIO & MID-CLIPS</p>

          <div className="flex-grow overflow-y-auto max-h-[160px] pr-1 space-y-2">
            {recordingsList.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-6">
                <p className="text-[9px] font-mono text-white/35 uppercase">NO TAPES IN MEMORY</p>
                <p className="text-[9px] text-white/20 mt-1">Press Start Recording to capture tracks!</p>
              </div>
            ) : (
              recordingsList.map((rec) => {
                const isPlaybackActive = activePlaybackId === rec.id;
                const isExportingThis = exportingId === rec.id;
                
                return (
                  <div
                    key={rec.id}
                    onClick={() => handlePlayToggle(rec)}
                    className={`
                      group p-2.5 rounded-lg bg-white/5 border text-left transition relative cursor-pointer flex justify-between items-center hover:border-white/10
                      ${isPlaybackActive ? 'border-[#00f2ff]/45 shadow shadow-[#00f2ff]/10 bg-white/10' : 'border-white/5'}
                    `}
                  >
                    <div className="flex flex-col gap-0.5 overflow-hidden pr-2">
                      <span className="font-semibold text-slate-200 text-xs truncate max-w-[120px] group-hover:text-[#00f2ff] transition-colors">
                        {rec.title}
                      </span>
                      <div className="flex items-center gap-2 text-[9px] text-slate-400 font-mono">
                        <span className="flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5 text-slate-500" />
                          {Math.round(rec.duration / 100) / 10}s
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Calendar className="w-2.5 h-2.5 text-slate-500" />
                          {rec.timestamp}
                        </span>
                      </div>
                    </div>

                    {/* Quick export indicators */}
                    <div className="flex items-center gap-1.5 z-10">
                      {isExportingThis ? (
                        <div className="flex items-center gap-1 bg-white/5 border border-white/5 px-1.5 py-0.5 rounded text-[8px] font-mono text-[#00f2ff]">
                          <Percent className="w-2.5 h-2.5 text-[#00f2ff] animate-spin" />
                          {exportProgress}%
                        </div>
                      ) : (
                        <button
                          id={`btn-export-wav-${rec.id}`}
                          onClick={(e) => handleWavExportClick(rec, e)}
                          title="WASM Fast Render as 16-bit WAV file"
                          className="p-1 rounded bg-[#050506]/30 border border-white/5 hover:border-[#00f2ff]/50 hover:bg-[#050506] hover:text-[#00f2ff] text-slate-400 transition cursor-pointer"
                        >
                          <CloudDownload className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        id={`btn-delete-recording-${rec.id}`}
                        onClick={(e) => deleteRecording(rec.id, e)}
                        title="Delete recording asset"
                        className="p-1 rounded bg-[#050506]/30 border border-white/5 hover:border-red-500/50 hover:bg-[#050506] hover:text-red-400 text-slate-400 transition cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
