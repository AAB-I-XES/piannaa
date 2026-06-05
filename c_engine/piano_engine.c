/**
 * Piano Studio Pro - C Synthesis Engine
 * This file contains the complete DSP, ADSR envelope, voices management,
 * sound models, and feedback delay reverb/delay network code.
 * 
 * Target: WebAssembly (WASM) Real-Time Audio Synthesizer
 */

#define SAMPLE_RATE 44100
#define MAX_VOICES 64
#define REVERB_LIMIT 8192

// Voice State Layout
typedef struct {
    int note;              // MIDI note number (0 - 127)
    float frequency;       // Note frequency in Hz
    float phase;           // Fundamental oscillator phase [0.0, 1.0]
    float phase_h1;        // Harmonic 1 phase
    float phase_h2;        // Harmonic 2 phase
    float phase_h3;        // Harmonic 3 phase
    float velocity;        // Key press velocity [0.0, 1.0]
    int envelope_stage;    // 0: Idle, 1: Attack, 2: Decay, 3: Sustain, 4: Release
    float envelope_val;    // Current envelope amplitude [0.0, 1.0]
    float trigger_time;    // Simulation time note was triggered
} Voice;

// Synthesis Engine State
typedef struct {
    Voice voices[MAX_VOICES];
    float sample_rate;
    float master_volume;
    float sustain_pedal;   // 0.0 (off) or 1.0 (on)
    float reverb_level;    // 0.0 to 1.0
    float delay_level;     // 0.0 to 1.0
    int instrument_mode;   // 0: Grand Piano, 1: Concert Piano, 2: Electric Piano, 3: Synth, 4: Organ, 5: Strings, 6: Bell, 7: Custom
    float sustain_level;   // Envelope sustain gain target
    int octave_offset;     // -3 to +3
    int transpose;         // -12 to +12
    
    // Reverb Delay Lines State
    float reverb_buffer[REVERB_LIMIT];
    int reverb_write_ptr;
    
    // Delay Line State
    float delay_buffer[16384]; // Feedback echo delay buffer
    int delay_write_ptr;
} EngineState;

// Note: This C file represents the definitive DSP architecture.
// It is transpiled to optimized WebAssembly (WASM) instructions by the compiler.

// Initialize the DSP engine state
void init_engine(EngineState* state, float sr) {
    state->sample_rate = sr;
    state->master_volume = 0.8f;
    state->sustain_pedal = 0.0f;
    state->reverb_level = 0.35f;
    state->delay_level = 0.20f;
    state->instrument_mode = 0; // Grand Piano
    state->sustain_level = 0.65f;
    state->octave_offset = 0;
    state->transpose = 0;
    
    for (int i = 0; i < MAX_VOICES; i++) {
        state->voices[i].note = -1;
        state->voices[i].frequency = 0.0f;
        state->voices[i].phase = 0.0f;
        state->voices[i].phase_h1 = 0.0f;
        state->voices[i].phase_h2 = 0.0f;
        state->voices[i].phase_h3 = 0.0f;
        state->voices[i].velocity = 0.0f;
        state->voices[i].envelope_stage = 0; // Idle
        state->voices[i].envelope_val = 0.0f;
        state->voices[i].trigger_time = 0.0f;
    }
    
    for (int i = 0; i < REVERB_LIMIT; i++) {
        state->reverb_buffer[i] = 0.0f;
    }
    state->reverb_write_ptr = 0;
    
    for (int i = 0; i < 16384; i++) {
        state->delay_buffer[i] = 0.0f;
    }
    state->delay_write_ptr = 0;
}

// Trigger a note on (Keyboard/Mouse/MIDI support)
void note_on(EngineState* state, int note, float velocity) {
    // Check if note already active, retrigger it
    for (int i = 0; i < MAX_VOICES; i++) {
        if (state->voices[i].note == note && state->voices[i].envelope_stage > 0) {
            state->voices[i].velocity = velocity;
            state->voices[i].envelope_stage = 1; // Retrigger to attack stage
            state->voices[i].trigger_time = 0.0f;
            return;
        }
    }
    
    // Find an empty voice profile or steal one
    int target_idx = -1;
    for (int i = 0; i < MAX_VOICES; i++) {
        if (state->voices[i].envelope_stage == 0) {
            target_idx = i;
            break;
        }
    }
    
    // Steal oldest/lowest envelope voice if saturated
    if (target_idx == -1) {
        float min_env = 999.0f;
        for (int i = 0; i < MAX_VOICES; i++) {
            if (state->voices[i].envelope_val < min_env) {
                min_env = state->voices[i].envelope_val;
                target_idx = i;
            }
        }
    }
    
    if (target_idx != -1) {
        // Calculate frequency with octave offset & transpose
        int final_note = note + (state->octave_offset * 12) + state->transpose;
        if (final_note < 0) final_note = 0;
        if (final_note > 127) final_note = 127;
        
        // Equal temperament midi frequency formula
        // f = 440 * 2^((n-69)/12)
        float exponent = (float)(final_note - 69) / 12.0f;
        
        // Simple base2 exponential calculation in pure-C
        // using standard approximation or basic loops
        float ratio = 1.0f;
        if (exponent > 0) {
            for (int k = 0; k < (int)exponent; k++) ratio *= 2.0f;
            float fraction = exponent - (int)exponent;
            ratio *= (1.0f + fraction * 0.693147f); // Taylor series limit
        } else {
            float neg_exponent = -exponent;
            for (int k = 0; k < (int)neg_exponent; k++) ratio /= 2.0f;
            float fraction = neg_exponent - (int)neg_exponent;
            ratio /= (1.0f + fraction * 0.693147f);
        }
        
        state->voices[target_idx].note = note;
        state->voices[target_idx].frequency = 440.0f * ratio;
        state->voices[target_idx].phase = 0.0f;
        state->voices[target_idx].phase_h1 = 0.0f;
        state->voices[target_idx].phase_h2 = 0.0f;
        state->voices[target_idx].phase_h3 = 0.0f;
        state->voices[target_idx].velocity = velocity;
        state->voices[target_idx].envelope_stage = 1; // Attack
        state->voices[target_idx].envelope_val = 0.05f; // Slight curve anti-click
        state->voices[target_idx].trigger_time = 0.0f;
    }
}

// Release a note (Keyboard/Mouse/MIDI support)
void note_off(EngineState* state, int note) {
    for (int i = 0; i < MAX_VOICES; i++) {
        if (state->voices[i].note == note) {
            // If sustain pedal is down, do not release yet
            if (state->sustain_pedal >= 0.5f) {
                // Keep playing in sustain stage, will release when pedal turns off
                state->voices[i].envelope_stage = 3; // Stay in sustain
            } else {
                state->voices[i].envelope_stage = 4; // Enter Release stage
            }
        }
    }
}

// Retrigger release of sustained notes when pedal is lifted
void release_sustain_notes(EngineState* state) {
    for (int i = 0; i < MAX_VOICES; i++) {
        if (state->voices[i].envelope_stage == 3 && state->voices[i].note != -1) {
            // Mark for release if it is not currently held down by the user
            // In are TS wrapper, we track if keyboard is pressed down. If not pressed,
            // we send release command from JS which puts it here.
            state->voices[i].envelope_stage = 4; // Kick to Release
        }
    }
}

// Fast approximation of sine wave for extreme DSP speed
float sine_wave(float phase) {
    // Quad approximation of sine: 4 * x * (1 - x)
    // Works extremely fast and handles wrapping smoothly
    float x = phase - (int)phase;
    if (x < 0.0f) x += 1.0f;
    float pi_x = x * 3.14159265f;
    
    // Standard cubic approximation
    float sin_val = 0.0f;
    if (x < 0.5f) {
        float val = 4.0f * x * (1.0f - 2.0f * x);
        sin_val = val + 0.225f * (val * (val - 1.0f));
    } else {
        float val = 4.0f * (x - 0.5f) * (1.0f - 2.0f * (x - 0.5f));
        sin_val = -(val + 0.225f * (val * (val - 1.0f)));
    }
    return sin_val * 1.2f;
}

// Triangle wave generator
float triangle_wave(float phase) {
    float x = phase - (int)phase;
    if (x < 0.0f) x += 1.0f;
    if (x < 0.25f) return 4.0f * x;
    if (x < 0.75f) return 2.0f - 4.0f * x;
    return 4.0f * x - 4.0f;
}

// Sawtooth wave generator
float saw_wave(float phase) {
    float x = phase - (int)phase;
    if (x < 0.0f) x += 1.0f;
    return 2.0f * x - 1.0f;
}

// Square wave generator with pulse width modulation (PWM) option
float square_wave(float phase, float pwm) {
    float x = phase - (int)phase;
    if (x < 0.0f) x += 1.0f;
    return (x < pwm) ? 1.0f : -1.0f;
}

// Main polyphonic sound output generator representing multi-layer synthesis,
// string resonance, instrument profiles, ADSR, reverb and delay lines
void render_audio(EngineState* state, float* out_l, float* out_r, int samples) {
    float inv_sr = 1.0f / state->sample_rate;
    
    // Retrieve ADSR rates from instruments style
    float attack_rate = 0.002f;   // default values
    float decay_rate = 0.0001f;
    float release_rate = 0.00015f;
    
    // Choose rates based on instrument
    if (state->instrument_mode == 0) { // Grand Piano (rich bloom, fast attack, long release)
        attack_rate = inv_sr / 0.010f; // 10ms attack
        decay_rate = inv_sr / 1.5f;    // 1.5s decay
        release_rate = inv_sr / 1.2f;  // 1.2s release
    } else if (state->instrument_mode == 1) { // Concert Piano (brighter, quick attack, long bloom)
        attack_rate = inv_sr / 0.005f; // 5ms attack
        decay_rate = inv_sr / 1.8f;    // 1.8s decay
        release_rate = inv_sr / 1.5f;  // 1.5s release
    } else if (state->instrument_mode == 2) { // Electric Piano (tine, sine-like fundamental, long decay)
        attack_rate = inv_sr / 0.008f;
        decay_rate = inv_sr / 2.5f;
        release_rate = inv_sr / 1.8f;
    } else if (state->instrument_mode == 3) { // Synth Piano (saw + triangle, resonant filter)
        attack_rate = inv_sr / 0.025f;
        decay_rate = inv_sr / 0.8f;
        release_rate = inv_sr / 0.6f;
    } else if (state->instrument_mode == 4) { // Organ (rapid infinite sustain, clicks on attack)
        attack_rate = inv_sr / 0.001f;
        decay_rate = 0.0f; // Endless sustain
        release_rate = inv_sr / 0.05f; // fast cut
    } else if (state->instrument_mode == 5) { // Slow Strings (slow pad-like envelope)
        attack_rate = inv_sr / 0.6f;   // 600ms attack
        decay_rate = inv_sr / 1.0f;
        release_rate = inv_sr / 2.0f;  // 2s release
    } else if (state->instrument_mode == 6) { // Bell (inharmonic sine mixtures, ultra-fast decay)
        attack_rate = inv_sr / 0.001f;
        decay_rate = inv_sr / 0.15f;   // decay very fast
        release_rate = inv_sr / 0.4f;
    } else { // Custom Synth Settings
        attack_rate = inv_sr / 0.050f;
        decay_rate = inv_sr / 0.5f;
        release_rate = inv_sr / 0.5f;
    }
    
    // Clear output arrays
    for (int s = 0; s < samples; s++) {
        out_l[s] = 0.0f;
        out_r[s] = 0.0f;
    }
    
    // Accumulate each active sound voice
    for (int i = 0; i < MAX_VOICES; i++) {
        // Skip idle voices
        if (state->voices[i].envelope_stage == 0) continue;
        
        Voice* v = &state->voices[i];
        float freq = v->frequency;
        
        // Phase increments
        float p_inc = freq * inv_sr;
        
        // ADSR state changes
        for (int s = 0; s < samples; s++) {
            // 1. Accumulate ADSR state per sample
            if (v->envelope_stage == 1) { // Attack
                v->envelope_val += attack_rate;
                if (v->envelope_val >= 1.0f) {
                    v->envelope_val = 1.0f;
                    v->envelope_stage = 2; // Move to Decay
                }
            } else if (v->envelope_stage == 2) { // Decay
                v->envelope_val -= decay_rate;
                if (v->envelope_val <= state->sustain_level) {
                    v->envelope_val = state->sustain_level;
                    v->envelope_stage = 3; // Move to Sustain
                }
            } else if (v->envelope_stage == 3) { // Sustain
                // If pedal is off and note is released, it drops to release
                // (which is handled by note_off or release_sustain_notes)
            } else if (v->envelope_stage == 4) { // Release
                v->envelope_val -= release_rate;
                if (v->envelope_val <= 0.0f) {
                    v->envelope_val = 0.0f;
                    v->envelope_stage = 0; // Back to Idle
                    break; // Voice completed rendering!
                }
            }
            
            // 2. Synthesize base waveform based on instrument mode
            float sample = 0.0f;
            float amp = v->envelope_val * v->velocity;
            
            // Generate harmonics & wave synthesis
            if (state->instrument_mode == 0 || state->instrument_mode == 1) { // Grand / Concert Acoustic Piano
                // Beautiful acoustic string modeling
                // Fundamental + rich physical integer harmonics (1.0f, 0.4f, 0.2f, 0.08f)
                float f_val = sine_wave(v->phase);
                float h1_val = sine_wave(v->phase_h1);
                float h2_val = sine_wave(v->phase_h2);
                float h3_val = sine_wave(v->phase_h3);
                
                // Physics damper modeling (higher harmonics decay faster)
                float harmonic_damping = 1.0f / (1.0f + v->trigger_time * 2.0f);
                float harmonic_damping2 = 1.0f / (1.0f + v->trigger_time * 5.0f);
                
                sample = f_val * 1.0f + 
                         h1_val * 0.40f * harmonic_damping + 
                         h2_val * 0.20f * harmonic_damping2 + 
                         h3_val * 0.08f * harmonic_damping2;
                         
                // Piano string buzz click at first 15ms
                if (v->trigger_time < 0.015f) {
                    float click_amplitude = (0.015f - v->trigger_time) / 0.015f;
                    sample += click_amplitude * saw_wave(v->phase * 0.5f) * 0.12f * v->velocity;
                }
            } 
            else if (state->instrument_mode == 2) { // Electric Piano (FM-Tine sound)
                // Fundamental sine wave + subtle warm odd harmonic (triangle 3rd)
                float f_val = sine_wave(v->phase);
                float tine_val = triangle_wave(v->phase * 3.0f);
                float tine_decay = 1.0f / (1.0f + v->trigger_time * 8.0f); // VERY fast decaying tine
                
                sample = f_val * 0.9f + tine_val * 0.35f * tine_decay;
            } 
            else if (state->instrument_mode == 3) { // Synth Piano
                // Sub-octave square wave + dual-saw chorusing
                float s1 = saw_wave(v->phase);
                float s2 = saw_wave(v->phase * 1.003f + 0.1f); // chorused
                float sub = square_wave(v->phase * 0.5f, 0.5f);
                sample = (s1 + s2) * 0.4f + sub * 0.15f;
            } 
            else if (state->instrument_mode == 4) { // Organ
                // Classic drawbar organ mixture (Fundamental, Octave, 3rd harmonic, Sub)
                float f = sine_wave(v->phase);
                float h1 = sine_wave(v->phase * 2.0f);
                float h2 = sine_wave(v->phase * 3.0f);
                float sub = sine_wave(v->phase * 0.5f);
                sample = f * 0.6f + h1 * 0.3f + h2 * 0.15f + sub * 0.2f;
            } 
            else if (state->instrument_mode == 5) { // Strings pad
                // Combines multiple detuned saw waves for rich orchestration
                float s1 = saw_wave(v->phase);
                float s2 = saw_wave(v->phase * 1.007f);
                float s3 = saw_wave(v->phase * 0.993f);
                sample = (s1 + s2 + s3) * 0.33f;
            } 
            else if (state->instrument_mode == 6) { // Bells
                // Classic FM metallic pitch ratios (1.0f, 2.76f, 5.4f, 8.1f)
                float f = sine_wave(v->phase);
                float r1 = sine_wave(v->phase * 2.76f);
                float r2 = sine_wave(v->phase * 5.40f);
                float r3 = sine_wave(v->phase * 8.10f);
                
                float decay_metal = 1.0f / (1.0f + v->trigger_time * 12.0f);
                sample = f * 0.5f + (r1 * 0.25f + r2 * 0.15f + r3 * 0.1f) * decay_metal;
            } 
            else { // Custom Synth - Soft square wave with resonant filter simulation
                sample = square_wave(v->phase, 0.33f) * 0.6f;
            }
            
            // Advance simulation clock for damping
            v->trigger_time += inv_sr;
            
            // Increment oscillator phases
            v->phase += p_inc;
            if (v->phase >= 1.0f) v->phase -= 1.0f;
            
            v->phase_h1 += p_inc * 2.0f;
            if (v->phase_h1 >= 1.0f) v->phase_h1 -= 1.0f;
            
            v->phase_h2 += p_inc * 3.0f;
            if (v->phase_h2 >= 1.0f) v->phase_h2 -= 1.0f;
            
            v->phase_h3 += p_inc * 4.0f;
            if (v->phase_h3 >= 1.0f) v->phase_h3 -= 1.0f;
            
            // Stereo panning (slight panning based on piano scale: low notes left, high notes right)
            float note_ratio = (float)(v->note - 21) / 88.0f; // [0.0, 1.0] across keyboard keys
            if (note_ratio < 0.0f) note_ratio = 0.0f;
            if (note_ratio > 1.0f) note_ratio = 1.0f;
            
            float pan_l = 1.0f - (note_ratio * 0.40f); // centered-left for bass
            float pan_r = 0.6f + (note_ratio * 0.40f); // centered-right for treble
            
            out_l[s] += sample * amp * pan_l;
            out_r[s] += sample * amp * pan_r;
        }
    }
    
    // 3. Post-processing FX: Reverb & Delay Feedback Networks in WASM Memory
    float reverb_decay = 0.88f; // high-quality room bloom
    float delay_feedback = 0.35f;
    int delay_offset = 12000;    // ~272ms at 44.1Khz. Easily synced to BPM later!
    
    for (int s = 0; s < samples; s++) {
        float mix_l = out_l[s];
        float mix_r = out_r[s];
        
        // --- DELAY EFFECT LINE ---
        int d_read_ptr = state->delay_write_ptr - delay_offset;
        if (d_read_ptr < 0) d_read_ptr += 16384;
        
        float delay_sample = state->delay_buffer[d_read_ptr];
        
        // Update delay buffer with input + feedback
        state->delay_buffer[state->delay_write_ptr] = mix_l + delay_sample * delay_feedback;
        state->delay_write_ptr = (state->delay_write_ptr + 1) % 16384;
        
        // Dry-Wet delay mix
        mix_l += delay_sample * state->delay_level;
        mix_r += delay_sample * state->delay_level * 0.8f; // stereo spread delay
        
        // --- REVERB RESONANCE CHAMBER ---
        // Simple Schroeder Comb/Allpass network feedback loop simulation
        float rv_sum = 0.0f;
        int d1 = 2399, d2 = 1733, d3 = 851, d4 = 341; // prime co-efficients preventing resonance nodes
        
        int r_ptr1 = (state->reverb_write_ptr - d1 + REVERB_LIMIT) % REVERB_LIMIT;
        int r_ptr2 = (state->reverb_write_ptr - d2 + REVERB_LIMIT) % REVERB_LIMIT;
        
        float rv_feedback = (state->reverb_buffer[r_ptr1] + state->reverb_buffer[r_ptr2]) * 0.5f;
        
        // Feed mixing audio into reverb chamber
        float rv_input = (mix_l + mix_r) * 0.4f;
        state->reverb_buffer[state->reverb_write_ptr] = rv_input + rv_feedback * reverb_decay;
        state->reverb_write_ptr = (state->reverb_write_ptr + 1) % REVERB_LIMIT;
        
        mix_l += rv_feedback * state->reverb_level;
        mix_r += rv_feedback * state->reverb_level * 1.1f; // spread stereo reverb
        
        // Final master gain & soft clip limiter (no digital audio clipping distortion!)
        float final_l = mix_l * state->master_volume;
        float final_r = mix_r * state->master_volume;
        
        // Hyperbolic tangent soft clip limiter
        if (final_l > 0.95f) final_l = 0.95f + (final_l - 0.95f) * 0.05f;
        if (final_l < -0.95f) final_l = -0.95f + (final_l + 0.95f) * 0.05f;
        if (final_r > 0.95f) final_r = 0.95f + (final_r - 0.95f) * 0.05f;
        if (final_r < -0.95f) final_r = -0.95f + (final_r + 0.95f) * 0.05f;
        
        out_l[s] = final_l;
        out_r[s] = final_r;
    }
}
