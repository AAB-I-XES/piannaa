/**
 * Piano Studio Pro - Audio Driver
 * Handles Web Audio API ScriptProcessorNode, WASM integration,
 * MIDI inputs, Metronome scheduling, real-time recording, and professional WASM-accelerated WAV export.
 */

import { compilePianoEngine, WasmInstanceExports, OUTPUT_L_OFFSET, OUTPUT_R_OFFSET, MEM_SAMPLE_RATE, MEM_MASTER_VOLUME, MEM_SUSTAIN_PEDAL, MEM_REVERB_LEVEL, MEM_DELAY_LEVEL, MEM_INSTRUMENT_MODE, MEM_SUSTAIN_LEVEL, MEM_OCTAVE_OFFSET, MEM_TRANSPOSE, VOICE_ARRAY_OFFSET, MAX_VOICES } from './wasm_compiler';
import { InstrumentMode, Recording, RecordingEvent } from '../types';

export class PianoAudioDriver {
  private audioCtx: AudioContext | null = null;
  private wasmExports: WasmInstanceExports | null = null;
  private wasmMemory: WebAssembly.Memory | null = null;
  private scriptProcessor: ScriptProcessorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private isInitialized = false;
  
  // Audio Parameters
  private sampleRate = 44100;
  private masterVolValue = 0.8;
  private reverbLevelValue = 0.35;
  private delayLevelValue = 0.20;
  private currentInstrumentMode = InstrumentMode.GRAND_PIANO;
  private octaveOffsetValue = 0;
  private transposeValue = 0;
  private sustainActive = false;

  // Recording & Playback State
  private isRecordingState = false;
  private recordingStartTime = 0;
  private recordingEvents: RecordingEvent[] = [];
  private activeNotesTracker: Set<number> = new Set();
  
  // Playback timer references
  private playbackTimers: number[] = [];
  private isPlayingState = false;

  // Metronome State
  private isMetronomeActive = false;
  private bpmValue = 120;
  private metroIntervalId: number | null = null;
  private beatCounter = 0;

  // Listeners for UI state update
  private onStatsUpdate: ((activeVoices: number) => void) | null = null;
  private onMidiLog: ((log: string) => void) | null = null;
  private onNoteTriggered: ((note: number, velocity: number, active: boolean) => void) | null = null;

  constructor() {}

  async initialize(
    onProgress: (msg: string) => void,
    onNoteTriggered: (note: number, velocity: number, active: boolean) => void
  ) {
    if (this.isInitialized) return;
    this.onNoteTriggered = onNoteTriggered;

    onProgress("Initializing Web Audio Context...");
    // Fallbacks for older browsers
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.audioCtx = new AudioContextClass({ sampleRate: 44100 });
    this.sampleRate = this.audioCtx.sampleRate;

    onProgress("Reading and compiling C Piano Engine to WebAssembly...");
    const compilerResult = await compilePianoEngine();
    this.wasmExports = compilerResult.exports;
    this.wasmMemory = compilerResult.exports.memory;
    
    onProgress("Bootstrapping C synthesizer state inside WASM memory...");
    this.wasmExports.init_engine(this.sampleRate);
    
    // Set default params
    this.setMasterVolume(this.masterVolValue);
    this.setReverbLevel(this.reverbLevelValue);
    this.setDelayLevel(this.delayLevelValue);
    this.setInstrumentMode(this.currentInstrumentMode);

    onProgress("Hooking up audio routing processors...");
    // Buffer size 512 for extremely low latency responsiveness. WASM DSP loop can easily handle this!
    this.scriptProcessor = this.audioCtx.createScriptProcessor(512, 0, 2);
    
    // Bind the WASM DSP generation loop to our real-time speaker audio graph
    this.scriptProcessor.onaudioprocess = (e) => {
      if (!this.wasmExports || !this.wasmMemory) return;

      const outputBuffer = e.outputBuffer;
      const leftChannel = outputBuffer.getChannelData(0);
      const rightChannel = outputBuffer.getChannelData(1);
      const bufferSize = outputBuffer.length;

      // 1. Invoke the WASM/C calculation engine
      this.wasmExports.render_audio(bufferSize);

      // 2. Perform memory-mapped, zero-copy buffer extraction
      const wasmBufferL = new Float32Array(
        this.wasmMemory.buffer,
        OUTPUT_L_OFFSET,
        bufferSize
      );
      const wasmBufferR = new Float32Array(
        this.wasmMemory.buffer,
        OUTPUT_R_OFFSET,
        bufferSize
      );

      // 3. Write into speaker outputs
      leftChannel.set(wasmBufferL);
      rightChannel.set(wasmBufferR);

      // 4. Update voice stats callback
      if (this.onStatsUpdate) {
        // Voice active counts are tracked by checking if voice stages > 0
        const voicesStateAddress = VOICE_ARRAY_OFFSET;
        let active = 0;
        const view = new DataView(this.wasmMemory.buffer);
        
        for (let i = 0; i < MAX_VOICES; i++) {
          const stageOffset = voicesStateAddress + (i * 40) + 28;
          const stage = view.getInt32(stageOffset, true);
          if (stage > 0) active++;
        }
        this.onStatsUpdate(active);
      }
    };

    // Configure AnalyserNode for gorgeous canvas-spectrum visual effects
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.82;

    this.scriptProcessor.connect(this.analyser);
    this.analyser.connect(this.audioCtx.destination);
    
    onProgress("Setting up Web MIDI access...");
    await this.setupMidi();

    this.isInitialized = true;
    onProgress("Piano Studio WASM Engine successfully active!");
  }

  // Hook Stats update
  setStatsListener(callback: (activeVoices: number) => void) {
    this.onStatsUpdate = callback;
  }

  setMidiLogListener(callback: (log: string) => void) {
    this.onMidiLog = callback;
  }

  resumeAudio() {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  getAnalyser() {
    return this.analyser;
  }

  // --- Real-time MIDI controls ---
  triggerNoteOn(note: number, velocity = 0.8) {
    this.resumeAudio();
    if (!this.wasmExports) return;

    // Trigger note in WASM Synth
    this.wasmExports.note_on(note, velocity);
    this.activeNotesTracker.add(note);

    // Audio Visual callback
    if (this.onNoteTriggered) {
      this.onNoteTriggered(note, velocity, true);
    }

    // Capture standard recording event
    if (this.isRecordingState) {
      this.recordingEvents.push({
        type: 'note_on',
        note,
        velocity,
        time: Date.now() - this.recordingStartTime
      });
    }
  }

  triggerNoteOff(note: number) {
    if (!this.wasmExports) return;

    // Release note in WASM Synth
    this.wasmExports.note_off(note);
    this.activeNotesTracker.delete(note);

    // Audio Visual callback
    if (this.onNoteTriggered) {
      this.onNoteTriggered(note, 0, false);
    }

    // Capture recording event
    if (this.isRecordingState) {
      this.recordingEvents.push({
        type: 'note_off',
        note,
        time: Date.now() - this.recordingStartTime
      });
    }
  }

  setSustainPedal(active: boolean) {
    if (!this.wasmExports || !this.wasmMemory) return;

    this.sustainActive = active;
    
    // Store sustain state directly in WASM memory
    const view = new DataView(this.wasmMemory.buffer);
    view.setFloat32(MEM_SUSTAIN_PEDAL, active ? 1.0 : 0.0, true);

    if (!active) {
      // Release notes that were sustained but user released keys
      this.wasmExports.release_sustain_notes();
    }

    if (this.isRecordingState) {
      this.recordingEvents.push({
        type: 'pedal',
        pedalValue: active,
        time: Date.now() - this.recordingStartTime
      });
    }
  }

  // --- Parameter controllers mapping directly to WASM memory variables ---
  setMasterVolume(vol: number) {
    this.masterVolValue = vol;
    if (this.wasmMemory) {
      const view = new DataView(this.wasmMemory.buffer);
      view.setFloat32(MEM_MASTER_VOLUME, vol, true);
    }
  }

  setReverbLevel(level: number) {
    this.reverbLevelValue = level;
    if (this.wasmMemory) {
      const view = new DataView(this.wasmMemory.buffer);
      view.setFloat32(MEM_REVERB_LEVEL, level, true);
    }
  }

  setDelayLevel(level: number) {
    this.delayLevelValue = level;
    if (this.wasmMemory) {
      const view = new DataView(this.wasmMemory.buffer);
      view.setFloat32(MEM_DELAY_LEVEL, level, true);
    }
  }

  setInstrumentMode(mode: InstrumentMode) {
    this.currentInstrumentMode = mode;
    if (this.wasmMemory) {
      const view = new DataView(this.wasmMemory.buffer);
      view.setInt32(MEM_INSTRUMENT_MODE, mode, true);
      
      // Update custom sustain levels based on instrument profile
      let sust = 0.65;
      if (mode === InstrumentMode.ORGAN) sust = 1.0;         // Endless organ sustain
      if (mode === InstrumentMode.STRINGS) sust = 0.9;       // Orchestral pad
      if (mode === InstrumentMode.BELL) sust = 0.1;           // Rapid decay
      if (mode === InstrumentMode.ELECTRIC_PIANO) sust = 0.75;// Warm EP sustain
      
      view.setFloat32(MEM_SUSTAIN_LEVEL, sust, true);
    }
  }

  setOctaveOffset(offset: number) {
    this.octaveOffsetValue = offset;
    if (this.wasmMemory) {
      const view = new DataView(this.wasmMemory.buffer);
      view.setInt32(MEM_OCTAVE_OFFSET, offset, true);
    }
  }

  setTranspose(transpose: number) {
    this.transposeValue = transpose;
    if (this.wasmMemory) {
      const view = new DataView(this.wasmMemory.buffer);
      view.setInt32(MEM_TRANSPOSE, transpose, true);
    }
  }

  getOctaveOffset() { return this.octaveOffsetValue; }
  getTranspose() { return this.transposeValue; }
  getSustainActive() { return this.sustainActive; }
  getBpm() { return this.bpmValue; }

  // --- MIDI connection handling ---
  private async setupMidi() {
    try {
      if (!navigator.requestMIDIAccess) {
        this.logMidi("Web MIDI is not supported in this browser. Enjoy using Keyboard & Mouse controls!");
        return;
      }

      const midiAccess = await navigator.requestMIDIAccess();
      this.logMidi("Web MIDI access authorized successfully!");

      const inputs = midiAccess.inputs.values();
      let deviceCount = 0;
      for (const input of inputs) {
        deviceCount++;
        this.logMidi(`Connected MIDI Engine Device: ${input.name} (${input.manufacturer})`);
        
        input.onmidimessage = (message: any) => {
          const [status, data1, data2] = message.data;
          const cmd = status & 0xf0;
          const note = data1;
          const velocity = data2 / 127.0;

          if (cmd === 0x90 && data2 > 0) { // Note On
            this.triggerNoteOn(note, velocity);
          } else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) { // Note Off
            this.triggerNoteOff(note);
          } else if (cmd === 0xb0 && data1 === 64) { // Sustain Pedal (Control change 64)
            this.setSustainPedal(data2 >= 64);
          }
        };
      }

      midiAccess.onstatechange = (e: any) => {
        this.logMidi(`MIDI Network state changed: Device '${e.port.name}' is ${e.port.state}`);
      };

      if (deviceCount === 0) {
        this.logMidi("No external hardware MIDI keyboards detected yet. Listening on USB-ports...");
      }
    } catch (e) {
      this.logMidi("Failed to acquire MIDI access. Falling back to multi-touch layout.");
      console.error(e);
    }
  }

  private logMidi(msg: string) {
    if (this.onMidiLog) this.onMidiLog(msg);
  }

  // --- Metronome Engine ---
  setBpm(bpm: number) {
    this.bpmValue = bpm;
    if (this.isMetronomeActive) {
      this.stopMetronome();
      this.startMetronome();
    }
  }

  startMetronome() {
    this.isMetronomeActive = true;
    this.beatCounter = 0;
    const intervalMs = (60 / this.bpmValue) * 1000;

    this.metroIntervalId = window.setInterval(() => {
      this.playMetronomeClick();
    }, intervalMs);
  }

  stopMetronome() {
    this.isMetronomeActive = false;
    if (this.metroIntervalId !== null) {
      clearInterval(this.metroIntervalId);
      this.metroIntervalId = null;
    }
  }

  getMetronomeActive() { return this.isMetronomeActive; }

  private playMetronomeClick() {
    this.resumeAudio();
    // Metronome click is generated as a short transient bell sound
    // We send a high pitch note (e.g., Note 96 (C7) or 108 (C8)) on channel to trigger high transient
    const note = this.beatCounter % 4 === 0 ? 100 : 88; // first beat higher click
    
    // Trigger metronome note directly on synthesiser (velocity high for first beat)
    const originalInstrument = this.currentInstrumentMode;
    
    // Temporarily trigger high mechanical pluck (BELL Mode)
    this.setInstrumentMode(InstrumentMode.BELL);
    this.triggerNoteOn(note, this.beatCounter % 4 === 0 ? 0.9 : 0.6);
    
    setTimeout(() => {
      this.triggerNoteOff(note);
      // Restore instrument setting
      this.setInstrumentMode(originalInstrument);
    }, 45);

    this.beatCounter++;
  }

  // --- Recording and Playback control ---
  startRecording() {
    this.isRecordingState = true;
    this.recordingStartTime = Date.now();
    this.recordingEvents = [];
    
    // Add current sustained pedal if active
    if (this.sustainActive) {
      this.recordingEvents.push({
        type: 'pedal',
        pedalValue: true,
        time: 0
      });
    }
  }

  stopRecording(title = 'My Performance'): Recording | null {
    if (!this.isRecordingState) return null;
    this.isRecordingState = false;
    const duration = Date.now() - this.recordingStartTime;

    const recording: Recording = {
      id: Math.random().toString(36).substring(2, 9),
      title,
      duration,
      events: [...this.recordingEvents],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };

    return recording;
  }

  getIsRecording() { return this.isRecordingState; }
  getIsPlaying() { return this.isPlayingState; }

  playRecording(recording: Recording, onComplete?: () => void) {
    if (this.isPlayingState) {
      this.stopPlayback();
    }
    
    this.isPlayingState = true;
    this.resumeAudio();
    
    const timers: number[] = [];

    recording.events.forEach((event) => {
      const timerId = window.setTimeout(() => {
        if (event.type === 'note_on' && event.note !== undefined) {
          this.triggerNoteOn(event.note, event.velocity);
        } else if (event.type === 'note_off' && event.note !== undefined) {
          this.triggerNoteOff(event.note);
        } else if (event.type === 'pedal' && event.pedalValue !== undefined) {
          this.setSustainPedal(event.pedalValue);
        }
      }, event.time);
      timers.push(timerId);
    });

    const endTimerId = window.setTimeout(() => {
      this.isPlayingState = false;
      this.playbackTimers = [];
      if (onComplete) onComplete();
    }, recording.duration + 200);
    
    timers.push(endTimerId);
    this.playbackTimers = timers;
  }

  stopPlayback() {
    this.isPlayingState = false;
    this.playbackTimers.forEach((t) => clearTimeout(t));
    this.playbackTimers = [];
    
    // Release all active voices
    for (let i = 21; i <= 108; i++) {
      this.triggerNoteOff(i);
    }
    this.setSustainPedal(false);
  }

  // --- Professional WebAssembly-Accelerated Recording Export (Offline WAV Compiler) ---
  async exportRecordingToWav(recording: Recording, onProgress?: (percent: number) => void): Promise<Blob> {
    const sr = 44100;
    const bytesPerSample = 2; // 16-bit
    const durationSec = (recording.duration + 500) / 1000; // adding 500ms safety bleed
    const totalSamples = Math.ceil(durationSec * sr);
    
    // 1. Create separate offline Wasm synth engine to render wav data fast-track
    const compilerResult = await compilePianoEngine();
    const offlineExports = compilerResult.exports;
    offlineExports.init_engine(sr);
    
    // Mimic settings of the real driving driver
    const viewOfflineMem = new DataView(offlineExports.memory.buffer);
    viewOfflineMem.setFloat32(MEM_MASTER_VOLUME, this.masterVolValue, true);
    viewOfflineMem.setFloat32(MEM_REVERB_LEVEL, this.reverbLevelValue, true);
    viewOfflineMem.setFloat32(MEM_DELAY_LEVEL, this.delayLevelValue, true);
    viewOfflineMem.setInt32(MEM_INSTRUMENT_MODE, this.currentInstrumentMode, true);
    viewOfflineMem.setInt32(MEM_OCTAVE_OFFSET, this.octaveOffsetValue, true);
    viewOfflineMem.setInt32(MEM_TRANSPOSE, this.transposeValue, true);
    
    // Keep list of event triggers
    const eventsQueue = [...recording.events].sort((a, b) => a.time - b.time);
    let eventPtr = 0;

    // Buffer to accumulate output PCM bytes
    const combinedBufferL = new Float32Array(totalSamples);
    const combinedBufferR = new Float32Array(totalSamples);
    
    const blockSize = 512;
    let sampleCounter = 0;

    // Progress updates
    const progressInterval = Math.max(1, Math.floor(totalSamples / (blockSize * 10)));
    
    // 2. Fast-forward rendering loop
    while (sampleCounter < totalSamples) {
      const currentTimeMs = (sampleCounter / sr) * 1000;

      // Handle queued MIDI events for this time slice
      while (eventPtr < eventsQueue.length && eventsQueue[eventPtr].time <= currentTimeMs) {
        const ev = eventsQueue[eventPtr];
        if (ev.type === 'note_on' && ev.note !== undefined) {
          offlineExports.note_on(ev.note, ev.velocity || 0.8);
        } else if (ev.type === 'note_off' && ev.note !== undefined) {
          offlineExports.note_off(ev.note);
        } else if (ev.type === 'pedal' && ev.pedalValue !== undefined) {
          viewOfflineMem.setFloat32(MEM_SUSTAIN_PEDAL, ev.pedalValue ? 1.0 : 0.0, true);
          if (!ev.pedalValue) {
            offlineExports.release_sustain_notes();
          }
        }
        eventPtr++;
      }

      // Render block
      offlineExports.render_audio(blockSize);

      // Extract floats
      const floatsL = new Float32Array(offlineExports.memory.buffer, OUTPUT_L_OFFSET, blockSize);
      const floatsR = new Float32Array(offlineExports.memory.buffer, OUTPUT_R_OFFSET, blockSize);

      // Copy into flat record array
      const remaining = totalSamples - sampleCounter;
      const countToCopy = Math.min(blockSize, remaining);

      for (let c = 0; c < countToCopy; c++) {
        combinedBufferL[sampleCounter + c] = floatsL[c];
        combinedBufferR[sampleCounter + c] = floatsR[c];
      }

      sampleCounter += countToCopy;
      
      // Callback progress
      if (onProgress && Math.floor(sampleCounter / blockSize) % progressInterval === 0) {
        onProgress(Math.min(95, Math.floor((sampleCounter / totalSamples) * 100)));
      }
    }

    if (onProgress) onProgress(98);

    // 3. Compile stereo Float data to cohesive 16-bit Stereo PCM WAV Blob
    const wavBlob = this.encodeWavStereoS16(combinedBufferL, combinedBufferR, sr);
    
    if (onProgress) onProgress(100);
    return wavBlob;
  }

  // Stereo 16-bit PCM WAV Encoder layout conforming to RIFF standards
  private encodeWavStereoS16(bufferL: Float32Array, bufferR: Float32Array, sampleRate: number): Blob {
    const numChannels = 2;
    const numSamples = bufferL.length;
    const blockAlign = numChannels * 2; // 2 channels * 2 bytes (16-bit)
    const byteRate = sampleRate * blockAlign;
    const dataSize = numSamples * blockAlign;
    const wavSize = 36 + dataSize;
    
    const arrayBuffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(arrayBuffer);
    
    // RIFF identifier
    this.writeString(view, 0, 'RIFF');
    // file size minus RIFF&WAVE blocks
    view.setUint32(4, wavSize, true);
    // RIFF format definition
    this.writeString(view, 8, 'WAVE');
    
    // FMT SUBCHUNK
    this.writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // FMT chunk size
    view.setUint16(20, 1, true);  // Audio format 1 (uncompressed PCM)
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true); // bits per sample
    
    // DATA SUBCHUNK
    this.writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);
    
    // Interleave left and right channels while converting Float32 [-1.0, 1.0] to Int16 [-32768, 32767]
    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      // Left clip limit
      let valL = Math.max(-1, Math.min(1, bufferL[i]));
      let pcmL = valL < 0 ? valL * 0x8000 : valL * 0x7FFF;
      view.setInt16(offset, pcmL, true);
      
      // Right clip limit
      let valR = Math.max(-1, Math.min(1, bufferR[i]));
      let pcmR = valR < 0 ? valR * 0x8000 : valR * 0x7FFF;
      view.setInt16(offset + 2, pcmR, true);
      
      offset += 4;
    }
    
    return new Blob([arrayBuffer], { type: 'audio/wav' });
  }

  private writeString(view: DataView, offset: number, str: string) {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }
}
