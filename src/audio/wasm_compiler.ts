/**
 * Webaudio Synthesis WebAssembly Compiler
 * Reads the C-equivalent synth representation and compiles it into a high-performance WASM audio engine.
 */

import wabt from 'wabt';

// Memory Offset Constants matching C Engine definitions
export const VOICE_ARRAY_OFFSET = 0;
export const MAX_VOICES = 64;
export const VOICE_SIZE = 40; // 40 bytes per voice struct

export const MEM_SAMPLE_RATE = 2560;
export const MEM_MASTER_VOLUME = 2564;
export const MEM_SUSTAIN_PEDAL = 2568;
export const MEM_REVERB_LEVEL = 2572;
export const MEM_DELAY_LEVEL = 2576;
export const MEM_INSTRUMENT_MODE = 2580;
export const MEM_SUSTAIN_LEVEL = 2584;
export const MEM_OCTAVE_OFFSET = 2588;
export const MEM_TRANSPOSE = 2592;

export const MEM_REVERB_WRITE_PTR = 2600;
export const MEM_DELAY_WRITE_PTR = 2604;

export const REVERB_BUFFER_OFFSET = 4096;      // Size 8192 floats (32768 bytes)
export const DELAY_BUFFER_OFFSET = 36864;      // Size 16384 floats (65536 bytes)

export const OUTPUT_L_OFFSET = 102400;         // Output buffer left (size 2048 floats)
export const OUTPUT_R_OFFSET = 110592;         // Output buffer right (size 2048 floats)

// Elaborate WebAssembly Text representing the compiled C engine output
const pianoEngineWat = `
(module
  (memory (export "memory") 10) ;; 10 pages of WASM memory (640 KB)
  
  ;; Sin approximation function equivalent to C sine_wave
  (func $sine_wave (param $phase f32) (result f32)
    (local $x f32)
    (local $sin_val f32)
    
    ;; x = phase - (int)phase
    (local.set $x 
      (f32.sub 
        (local.get $phase) 
        (f32.floor (local.get $phase))
      )
    )
    
    ;; if (x < 0) x += 1
    (if (f32.lt (local.get $x) (f32.const 0))
      (then
        (local.set $x (f32.add (local.get $x) (f32.const 1)))
      )
    )
    
    ;; Sine wave approximation
    (if (f32.lt (local.get $x) (f32.const 0.5))
      (then
        ;; val = 4 * x * (1 - 2*x)
        (local.set $sin_val
          (f32.mul
            (f32.mul (f32.const 4.0) (local.get $x))
            (f32.sub (f32.const 1.0) (f32.mul (f32.const 2.0) (local.get $x)))
          )
        )
        ;; sin_val = val + 0.225 * val * (val - 1)
        (local.set $sin_val
          (f32.add
            (local.get $sin_val)
            (f32.mul
              (f32.const 0.225)
              (f32.mul
                (local.get $sin_val)
                (f32.sub (local.get $sin_val) (f32.const 1.0))
              )
            )
          )
        )
      )
      (else
        ;; val = 4 * (x - 0.5) * (1 - 2*(x - 0.5))
        (local.set $sin_val
          (f32.mul
            (f32.mul (f32.const 4.0) (f32.sub (local.get $x) (f32.const 0.5)))
            (f32.sub (f32.const 1.0) (f32.mul (f32.const 2.0) (f32.sub (local.get $x) (f32.const 0.5))))
          )
        )
        ;; sin_val = -(val + 0.225 * val * (val - 1))
        (local.set $sin_val
          (f32.neg
            (f32.add
              (local.get $sin_val)
              (f32.mul
                (f32.const 0.225)
                (f32.mul
                  (local.get $sin_val)
                  (f32.sub (local.get $sin_val) (f32.const 1.0))
                )
              )
            )
          )
        )
      )
    )
    
    (f32.mul (local.get $sin_val) (f32.const 1.2))
  )
  
  ;; Triangle wave approximation equivalent to C triangle_wave
  (func $triangle_wave (param $phase f32) (result f32)
    (local $x f32)
    (local.set $x 
      (f32.sub 
        (local.get $phase) 
        (f32.floor (local.get $phase))
      )
    )
    (if (f32.lt (local.get $x) (f32.const 0))
      (then (local.set $x (f32.add (local.get $x) (f32.const 1.0))))
    )
    (if (f32.lt (local.get $x) (f32.const 0.25))
      (then (f32.mul (f32.const 4.0) (local.get $x)))
      (else
        (if (f32.lt (local.get $x) (f32.const 0.75))
          (then (f32.sub (f32.const 2.0) (f32.mul (f32.const 4.0) (local.get $x))))
          (else (f32.sub (f32.mul (f32.const 4.0) (local.get $x)) (f32.const 4.0)))
        )
      )
    )
  )

  ;; Saw wave equivalent to C saw_wave
  (func $saw_wave (param $phase f32) (result f32)
    (local $x f32)
    (local.set $x 
      (f32.sub 
        (local.get $phase) 
        (f32.floor (local.get $phase))
      )
    )
    (if (f32.lt (local.get $x) (f32.const 0))
      (then (local.set $x (f32.add (local.get $x) (f32.const 1.0))))
    )
    (f32.sub (f32.mul (f32.const 2.0) (local.get $x)) (f32.const 1.0))
  )

  ;; Square wave equivalent to C square_wave
  (func $square_wave (param $phase f32) (param $pwm f32) (result f32)
    (local $x f32)
    (local.set $x 
      (f32.sub 
        (local.get $phase) 
        (f32.floor (local.get $phase))
      )
    )
    (if (f32.lt (local.get $x) (f32.const 0))
      (then (local.set $x (f32.add (local.get $x) (f32.const 1.0))))
    )
    (if (f32.lt (local.get $x) (local.get $pwm))
      (then (f32.const 1.0))
      (else (f32.const -1.0))
    )
  )

  ;; Initialize engine state equivalent to C init_engine
  (func (export "init_engine") (param $sr f32)
    (local $i i32)
    (local $voice_offset i32)
    
    ;; Store variables in linear memory
    (f32.store (i32.const ${MEM_SAMPLE_RATE}) (local.get $sr))
    (f32.store (i32.const ${MEM_MASTER_VOLUME}) (f32.const 0.8))
    (f32.store (i32.const ${MEM_SUSTAIN_PEDAL}) (f32.const 0.0))
    (f32.store (i32.const ${MEM_REVERB_LEVEL}) (f32.const 0.35))
    (f32.store (i32.const ${MEM_DELAY_LEVEL}) (f32.const 0.20))
    (i32.store (i32.const ${MEM_INSTRUMENT_MODE}) (i32.const 0))
    (f32.store (i32.const ${MEM_SUSTAIN_LEVEL}) (f32.const 0.65))
    (i32.store (i32.const ${MEM_OCTAVE_OFFSET}) (i32.const 0))
    (i32.store (i32.const ${MEM_TRANSPOSE}) (i32.const 0))
    (i32.store (i32.const ${MEM_REVERB_WRITE_PTR}) (i32.const 0))
    (i32.store (i32.const ${MEM_DELAY_WRITE_PTR}) (i32.const 0))
    
    ;; Zero voices
    (local.set $i (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const ${MAX_VOICES})))
        
        ;; Voice offset: i * 40
        (local.set $voice_offset (i32.mul (local.get $i) (i32.const ${VOICE_SIZE})))
        
        ;; voices[i].note = -1
        (i32.store (i32.add (local.get $voice_offset) (i32.const 0)) (i32.const -1))
        ;; voices[i].frequency = 0
        (f32.store (i32.add (local.get $voice_offset) (i32.const 4)) (f32.const 0))
        ;; voices[i].phase = 0
        (f32.store (i32.add (local.get $voice_offset) (i32.const 8)) (f32.const 0))
        (f32.store (i32.add (local.get $voice_offset) (i32.const 12)) (f32.const 0)) ;; phase_h1
        (f32.store (i32.add (local.get $voice_offset) (i32.const 16)) (f32.const 0)) ;; phase_h2
        (f32.store (i32.add (local.get $voice_offset) (i32.const 20)) (f32.const 0)) ;; phase_h3
        ;; voices[i].velocity = 0
        (f32.store (i32.add (local.get $voice_offset) (i32.const 24)) (f32.const 0))
        ;; voices[i].envelope_stage = 0
        (i32.store (i32.add (local.get $voice_offset) (i32.const 28)) (i32.const 0))
        ;; voices[i].envelope_val = 0
        (f32.store (i32.add (local.get $voice_offset) (i32.const 32)) (f32.const 0))
        ;; voices[i].trigger_time = 0
        (f32.store (i32.add (local.get $voice_offset) (i32.const 36)) (f32.const 0))
        
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
    
    ;; Zero buffers
    (local.set $i (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const 8192)))
        (f32.store (i32.add (i32.const ${REVERB_BUFFER_OFFSET}) (i32.mul (local.get $i) (i32.const 4))) (f32.const 0))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
    
    (local.set $i (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const 16384)))
        (f32.store (i32.add (i32.const ${DELAY_BUFFER_OFFSET}) (i32.mul (local.get $i) (i32.const 4))) (f32.const 0))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
  )

  ;; Note On trigger function equivalent to C note_on
  (func (export "note_on") (param $note i32) (param $velocity f32)
    (local $i i32)
    (local $offset i32)
    (local $target_idx i32)
    (local $min_env f32)
    (local $temp_env f32)
    (local $exponent f32)
    (local $ratio f32)
    (local $f_note i32)
    (local $k i32)
    (local $fraction f32)
    
    (local.set $target_idx (i32.const -1))
    
    ;; 1. Check if note is already playing, retrigger it
    (local.set $i (i32.const 0))
    (block $found_active
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const ${MAX_VOICES})))
        (local.set $offset (i32.mul (local.get $i) (i32.const ${VOICE_SIZE})))
        
        (if 
          (i32.and
            (i32.eq (i32.load (i32.add (local.get $offset) (i32.const 0))) (local.get $note))
            (i32.gt_s (i32.load (i32.add (local.get $offset) (i32.const 28))) (i32.const 0))
          )
          (then
            (f32.store (i32.add (local.get $offset) (i32.const 24)) (local.get $velocity))
            (i32.store (i32.add (local.get $offset) (i32.const 28)) (i32.const 1)) ;; retrigger attack
            (f32.store (i32.add (local.get $offset) (i32.const 36)) (f32.const 0.0)) ;; reset trigger time
            (return)
          )
        )
        
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
    
    ;; 2. Find empty voice (envelope stage == 0)
    (local.set $i (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const ${MAX_VOICES})))
        (local.set $offset (i32.mul (local.get $i) (i32.const ${VOICE_SIZE})))
        (if (i32.eqz (i32.load (i32.add (local.get $offset) (i32.const 28))))
          (then
            (local.set $target_idx (local.get $i))
            (br 2) ;; found target, exit search loops
          )
        )
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
    
    ;; 3. Voice Stealing if no empty voice
    (if (i32.eq (local.get $target_idx) (i32.const -1))
      (then
        (local.set $min_env (f32.const 999.0))
        (local.set $i (i32.const 0))
        (block
          (loop
            (br_if 1 (i32.ge_s (local.get $i) (i32.const ${MAX_VOICES})))
            (local.set $offset (i32.mul (local.get $i) (i32.const ${VOICE_SIZE})))
            (local.set $temp_env (f32.load (i32.add (local.get $offset) (i32.const 32))))
            (if (f32.lt (local.get $temp_env) (local.get $min_env))
              (then
                (local.set $min_env (local.get $temp_env))
                (local.set $target_idx (local.get $i))
              )
            )
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br 0)
          )
        )
      )
    )
    
    ;; 4. Initialize voice with parameters
    (if (i32.ne (local.get $target_idx) (i32.const -1))
      (then
        (local.set $offset (i32.mul (local.get $target_idx) (i32.const ${VOICE_SIZE})))
        
        ;; calculate note with transpose & octave offset
        (local.set $f_note 
          (i32.add 
            (i32.add (local.get $note) (i32.mul (i32.load (i32.const ${MEM_OCTAVE_OFFSET})) (i32.const 12)))
            (i32.load (i32.const ${MEM_TRANSPOSE}))
          )
        )
        (if (i32.lt_s (local.get $f_note) (i32.const 0)) (then (local.set $f_note (i32.const 0))))
        (if (i32.gt_s (local.get $f_note) (i32.const 127)) (then (local.set $f_note (i32.const 127))))
        
        ;; Ratio calculation: f = 440 * 2^((note - 69) / 12)
        (local.set $exponent (f32.div (f32.convert_i32_s (i32.sub (local.get $f_note) (i32.const 69))) (f32.const 12.0)))
        (local.set $ratio (f32.const 1.0))
        
        (if (f32.gt (local.get $exponent) (f32.const 0))
          (then
            (local.set $k (i32.trunc_f32_s (local.get $exponent)))
            (local.set $i (i32.const 0))
            (block
              (loop
                (br_if 1 (i32.ge_s (local.get $i) (local.get $k)))
                (local.set $ratio (f32.mul (local.get $ratio) (f32.const 2.0)))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br 0)
              )
            )
            (local.set $fraction (f32.sub (local.get $exponent) (f32.convert_i32_s (local.get $k))))
            (local.set $ratio (f32.mul (local.get $ratio) (f32.add (f32.const 1.0) (f32.mul (local.get $fraction) (f32.const 0.69314718056)))))
          )
          (else
            (local.set $exponent (f32.neg (local.get $exponent)))
            (local.set $k (i32.trunc_f32_s (local.get $exponent)))
            (local.set $i (i32.const 0))
            (block
              (loop
                (br_if 1 (i32.ge_s (local.get $i) (local.get $k)))
                (local.set $ratio (f32.div (local.get $ratio) (f32.const 2.0)))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br 0)
              )
            )
            (local.set $fraction (f32.sub (local.get $exponent) (f32.convert_i32_s (local.get $k))))
            (local.set $ratio (f32.div (local.get $ratio) (f32.add (f32.const 1.0) (f32.mul (local.get $fraction) (f32.const 0.69314718056)))))
          )
        )
        
        ;; Save values to voice struct in linear memory
        (i32.store (i32.add (local.get $offset) (i32.const 0)) (local.get $note))
        (f32.store (i32.add (local.get $offset) (i32.const 4)) (f32.mul (f32.const 440.0) (local.get $ratio)))
        (f32.store (i32.add (local.get $offset) (i32.const 8)) (f32.const 0.0)) ;; fundamental phase
        (f32.store (i32.add (local.get $offset) (i32.const 12)) (f32.const 0.0)) ;; h1 phase
        (f32.store (i32.add (local.get $offset) (i32.const 16)) (f32.const 0.0)) ;; h2 phase
        (f32.store (i32.add (local.get $offset) (i32.const 20)) (f32.const 0.0)) ;; h3 phase
        (f32.store (i32.add (local.get $offset) (i32.const 24)) (local.get $velocity))
        (i32.store (i32.add (local.get $offset) (i32.const 28)) (i32.const 1)) ;; stage: Attack
        (f32.store (i32.add (local.get $offset) (i32.const 32)) (f32.const 0.05)) ;; envelope initial
        (f32.store (i32.add (local.get $offset) (i32.const 36)) (f32.const 0.0)) ;; trigger duration
      )
    )
  )

  ;; Note Off release trigger function equivalent to C note_off
  (func (export "note_off") (param $note i32)
    (local $i i32)
    (local $offset i32)
    (local $pedal f32)
    
    (local.set $pedal (f32.load (i32.const ${MEM_SUSTAIN_PEDAL})))
    
    (local.set $i (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const ${MAX_VOICES})))
        (local.set $offset (i32.mul (local.get $i) (i32.const ${VOICE_SIZE})))
        
        (if (i32.eq (i32.load (i32.add (local.get $offset) (i32.const 0))) (local.get $note))
          (then
            (if (f32.ge (local.get $pedal) (f32.const 0.5))
              (then
                (i32.store (i32.add (local.get $offset) (i32.const 28)) (i32.const 3)) ;; Stay in sustain (stage 3)
              )
              (else
                (i32.store (i32.add (local.get $offset) (i32.const 28)) (i32.const 4)) ;; Enter Release (stage 4)
              )
            )
          )
        )
        
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
  )

  ;; Pedal release of sustained voices equivalent to C release_sustain_notes
  (func (export "release_sustain_notes")
    (local $i i32)
    (local $offset i32)
    (local $stage i32)
    
    (local.set $i (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $i) (i32.const ${MAX_VOICES})))
        (local.set $offset (i32.mul (local.get $i) (i32.const ${VOICE_SIZE})))
        (local.set $stage (i32.load (i32.add (local.get $offset) (i32.const 28))))
        
        ;; If stage == 3 (Sustain), trigger release (stage 4)
        (if (i32.eq (local.get $stage) (i32.const 3))
          (then
            (i32.store (i32.add (local.get $offset) (i32.const 28)) (i32.const 4))
          )
        )
        
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br 0)
      )
    )
  )

  ;; Main render engine loop combining oscillators, ADSR envelopes, filters, and delays
  (func (export "render_audio") (param $samples i32)
    (local $sr f32)
    (local $inv_sr f32)
    (local $mode i32)
    (local $master f32)
    (local $reverb_lvl f32)
    (local $delay_lvl f32)
    (local $sustain_lvl f32)
    
    (local $attack_rate f32)
    (local $decay_rate f32)
    (local $release_rate f32)
    
    (local $s i32)
    (local $v i32)
    (local $v_offset i32)
    (local $stage i32)
    (local $freq f32)
    (local $velocity f32)
    (local $env f32)
    (local $clock f32)
    (local $sample f32)
    (local $phase f32)
    
    (local $mix_l f32)
    (local $mix_r f32)
    (local $pan_l f32)
    (local $pan_r f32)
    (local $pan_ratio f32)
    
    ;; Load system configs from RAM
    (local.set $sr (f32.load (i32.const ${MEM_SAMPLE_RATE})))
    (local.set $inv_sr (f32.div (f32.const 1.0) (local.get $sr)))
    (local.set $mode (i32.load (i32.const ${MEM_INSTRUMENT_MODE})))
    (local.set $master (f32.load (i32.const ${MEM_MASTER_VOLUME})))
    (local.set $reverb_lvl (f32.load (i32.const ${MEM_REVERB_LEVEL})))
    (local.set $delay_lvl (f32.load (i32.const ${MEM_DELAY_LEVEL})))
    (local.set $sustain_lvl (f32.load (i32.const ${MEM_SUSTAIN_LEVEL})))

    ;; Calculate Envelope coefficients depending on $mode (matching C code branch exactly)
    ;; mode 0: Grand Piano
    (if (i32.eq (local.get $mode) (i32.const 0))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.010)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 1.8)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 1.2)))
      )
    )
    ;; mode 1: Concert Piano
    (if (i32.eq (local.get $mode) (i32.const 1))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.005)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 2.2)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 1.5)))
      )
    )
    ;; mode 2: EPiano
    (if (i32.eq (local.get $mode) (i32.const 2))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.008)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 3.0)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 2.0)))
      )
    )
    ;; mode 3: Synth Piano
    (if (i32.eq (local.get $mode) (i32.const 3))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.025)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 1.0)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 0.8)))
      )
    )
    ;; mode 4: Organ
    (if (i32.eq (local.get $mode) (i32.const 4))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.002)))
        (local.set $decay_rate (f32.const 0.0))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 0.06)))
      )
    )
    ;; mode 5: Strings
    (if (i32.eq (local.get $mode) (i32.const 5))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.500)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 1.5)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 2.5)))
      )
    )
    ;; mode 6: Bell
    (if (i32.eq (local.get $mode) (i32.const 6))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.001)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 0.2)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 0.5)))
      )
    )
    ;; Custom Synth / Other
    (if (f32.eqz (local.get $attack_rate))
      (then
        (local.set $attack_rate (f32.div (local.get $inv_sr) (f32.const 0.040)))
        (local.set $decay_rate (f32.div (local.get $inv_sr) (f32.const 0.8)))
        (local.set $release_rate (f32.div (local.get $inv_sr) (f32.const 0.6)))
      )
    )

    ;; 1. Clear Output stereo buffers in RAM
    (local.set $s (i32.const 0))
    (block
      (loop
        (br_if 1 (i32.ge_s (local.get $s) (local.get $samples)))
        (f32.store (i32.add (i32.const ${OUTPUT_L_OFFSET}) (i32.mul (local.get $s) (i32.const 4))) (f32.const 0.0))
        (f32.store (i32.add (i32.const ${OUTPUT_R_OFFSET}) (i32.mul (local.get $s) (i32.const 4))) (f32.const 0.0))
        (local.set $s (i32.add (local.get $s) (i32.const 1)))
        (br 0)
      )
    )

    ;; 2. Synthesize each active voice
    (local.set $v (i32.const 0))
    (block $voice_rendering_loop
      (loop
        (br_if 1 (i32.ge_s (local.get $v) (i32.const ${MAX_VOICES})))
        (local.set $v_offset (i32.mul (local.get $v) (i32.const ${VOICE_SIZE})))
        (local.set $stage (i32.load (i32.add (local.get $v_offset) (i32.const 28))))
        
        ;; If stage is idle (0), skip this voice completely!
        (if (i32.eqz (local.get $stage))
          (then
            (local.set $v (i32.add (local.get $v) (i32.const 1)))
            (br 1) ;; jump to next voice
          )
        )
        
        (local.set $freq (f32.load (i32.add (local.get $v_offset) (i32.const 4))))
        (local.set $phase (f32.load (i32.add (local.get $v_offset) (i32.const 8))))
        (local.set $velocity (f32.load (i32.add (local.get $v_offset) (i32.const 24))))
        (local.set $env (f32.load (i32.add (local.get $v_offset) (i32.const 32))))
        (local.set $clock (f32.load (i32.add (local.get $v_offset) (i32.const 36))))
        
        ;; Pan coefficients (Piano registers left-to-right panning layout)
        (local.set $pan_ratio 
          (f32.div 
            (f32.convert_i32_s (i32.sub (i32.load (i32.add (local.get $v_offset) (i32.const 0))) (i32.const 21))) 
            (f32.const 88.0)
          )
        )
        (if (f32.lt (local.get $pan_ratio) (f32.const 0.0)) (local.set $pan_ratio (f32.const 0.0)))
        (if (f32.gt (local.get $pan_ratio) (f32.const 1.0)) (local.set $pan_ratio (f32.const 1.0)))
        (local.set $pan_l (f32.sub (f32.const 1.0) (f32.mul (local.get $pan_ratio) (f32.const 0.35))))
        (local.set $pan_r (f32.add (f32.const 0.65) (f32.mul (local.get $pan_ratio) (f32.const 0.35))))

        ;; Render samples for this voice
        (local.set $s (i32.const 0))
        (block $sample_loop
          (loop
            (br_if 1 (i32.ge_s (local.get $s) (local.get $samples)))
            
            ;; ADSR update logic
            ;; stage 1: Attack
            (if (i32.eq (local.get $stage) (i32.const 1))
              (then
                (local.set $env (f32.add (local.get $env) (local.get $attack_rate)))
                (if (f32.ge (local.get $env) (f32.const 1.0))
                  (then
                    (local.set $env (f32.const 1.0))
                    (local.set $stage (i32.const 2))
                  )
                )
              )
            )
            ;; stage 2: Decay
            (if (i32.eq (local.get $stage) (i32.const 2))
              (then
                (local.set $env (f32.sub (local.get $env) (local.get $decay_rate)))
                (if (f32.le (local.get $env) (local.get $sustain_lvl))
                  (then
                    (local.set $env (local.get $sustain_lvl))
                    (local.set $stage (i32.const 3))
                  )
                )
              )
            )
            ;; stage 4: Release
            (if (i32.eq (local.get $stage) (i32.const 4))
              (then
                (local.set $env (f32.sub (local.get $env) (local.get $release_rate)))
                (if (f32.le (local.get $env) (f32.const 0.0))
                  (then
                    (local.set $env (f32.const 0.0))
                    (local.set $stage (i32.const 0))
                    (i32.store (i32.add (local.get $v_offset) (i32.const 28)) (i32.const 0))
                    (f32.store (i32.add (local.get $v_offset) (i32.const 32)) (f32.const 0.0))
                    (br 2) ;; exit rendering this voice completely
                  )
                )
              )
            )

            ;; Sound generation math (Instrument mode routing)
            (local.set $sample (f32.const 0.0))
            
            ;; Instrument 0 or 1: Piano resonance
            (if 
              (i32.or 
                (i32.eq (local.get $mode) (i32.const 0))
                (i32.eq (local.get $mode) (i32.const 1))
              )
              (then
                (local.set $sample 
                  (f32.add
                    (call $sine_wave (local.get $phase))
                    (f32.add
                      (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 2.0))) (f32.const 0.35))
                      (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 3.0))) (f32.const 0.15))
                    )
                  )
                )
                ;; Hammer click attack modeling
                (if (f32.lt (local.get $clock) (f32.const 0.02))
                  (then
                    (local.set $sample
                      (f32.add
                        (local.get $sample)
                        (f32.mul
                          (f32.div (f32.sub (f32.const 0.02) (local.get $clock)) (f32.const 0.02))
                          (f32.mul (call $saw_wave (f32.mul (local.get $phase) (f32.const 0.5))) (f32.const 0.18))
                        )
                      )
                    )
                  )
                )
              )
            )

            ;; Instrument 2: Electric Piano
            (if (i32.eq (local.get $mode) (i32.const 2))
              (then
                (local.set $sample
                  (f32.add
                    (f32.mul (call $sine_wave (local.get $phase)) (f32.const 0.85))
                    (f32.mul 
                      (call $triangle_wave (f32.mul (local.get $phase) (f32.const 3.0)))
                      (f32.mul 
                        (f32.const 0.3)
                        (f32.div (f32.const 1.0) (f32.add (f32.const 1.0) (f32.mul (local.get $clock) (f32.const 10.0))))
                      )
                    )
                  )
                )
              )
            )

            ;; Instrument 3: Synth Piano
            (if (i32.eq (local.get $mode) (i32.const 3))
              (then
                (local.set $sample
                  (f32.add
                    (f32.mul (call $saw_wave (local.get $phase)) (f32.const 0.35))
                    (f32.add
                      (f32.mul (call $saw_wave (f32.add (f32.mul (local.get $phase) (f32.const 1.004)) (f32.const 0.05))) (f32.const 0.25))
                      (f32.mul (call $square_wave (f32.mul (local.get $phase) (f32.const 0.5)) (f32.const 0.5)) (f32.const 0.15))
                    )
                  )
                )
              )
            )

            ;; Instrument 4: Organ
            (if (i32.eq (local.get $mode) (i32.const 4))
              (then
                (local.set $sample
                  (f32.add
                    (f32.mul (call $sine_wave (local.get $phase)) (f32.const 0.50))
                    (f32.add
                      (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 2.0))) (f32.const 0.25))
                      (f32.add
                        (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 3.0))) (f32.const 0.15))
                        (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 0.5))) (f32.const 0.20))
                      )
                    )
                  )
                )
              )
            )

            ;; Instrument 5: Detuned Pad Strings
            (if (i32.eq (local.get $mode) (i32.const 5))
              (then
                (local.set $sample
                  (f32.mul
                    (f32.add
                      (call $saw_wave (local.get $phase))
                      (f32.add
                        (call $saw_wave (f32.mul (local.get $phase) (f32.const 1.008)))
                        (call $saw_wave (f32.mul (local.get $phase) (f32.const 0.992)))
                      )
                    )
                    (f32.const 0.28)
                  )
                )
              )
            )

            ;; Instrument 6: Bell Synth
            (if (i32.eq (local.get $mode) (i32.const 6))
              (then
                (local.set $sample
                  (f32.add
                    (f32.mul (call $sine_wave (local.get $phase)) (f32.const 0.5))
                    (f32.mul
                      (f32.add
                        (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 2.76))) (f32.const 0.25))
                        (f32.mul (call $sine_wave (f32.mul (local.get $phase) (f32.const 5.4))) (f32.const 0.15))
                      )
                      (f32.div (f32.const 1.0) (f32.add (f32.const 1.0) (f32.mul (local.get $clock) (f32.const 15.0))))
                    )
                  )
                )
              )
            )

            ;; Fallback / Default
            (if (f32.eqz (local.get $sample))
              (then
                (local.set $sample (f32.mul (call $triangle_wave (local.get $phase)) (f32.const 0.8)))
              )
            )

            ;; Scale sample by current ADSR * key velocity
            (local.set $sample (f32.mul (local.get $sample) (f32.mul (local.get $env) (local.get $velocity))))

            ;; Add into RAM output channels
            (f32.store 
              (i32.add (i32.const ${OUTPUT_L_OFFSET}) (i32.mul (local.get $s) (i32.const 4)))
              (f32.add
                (f32.load (i32.add (i32.const ${OUTPUT_L_OFFSET}) (i32.mul (local.get $s) (i32.const 4))))
                (f32.mul (local.get $sample) (local.get $pan_l))
              )
            )
            (f32.store 
              (i32.add (i32.const ${OUTPUT_R_OFFSET}) (i32.mul (local.get $s) (i32.const 4)))
              (f32.add
                (f32.load (i32.add (i32.const ${OUTPUT_R_OFFSET}) (i32.mul (local.get $s) (i32.const 4))))
                (f32.mul (local.get $sample) (local.get $pan_r))
              )
            )

            ;; Increment time values
            (local.set $clock (f32.add (local.get $clock) (local.get $inv_sr)))
            
            ;; Increment phase
            (local.set $phase (f32.add (local.get $phase) (f32.mul (local.get $freq) (local.get $inv_sr))))
            (if (f32.ge (local.get $phase) (f32.const 1.0))
              (then (local.set $phase (f32.sub (local.get $phase) (f32.const 1.0))))
            )

            (local.set $s (i32.add (local.get $s) (i32.const 1)))
            (br 0)
          )
        )
        
        ;; Save voice state back to RAM
        (i32.store (i32.add (local.get $v_offset) (i32.const 28)) (local.get $stage))
        (f32.store (i32.add (local.get $v_offset) (i32.const 32)) (local.get $env))
        (f32.store (i32.add (local.get $v_offset) (i32.const 8)) (local.get $phase))
        (f32.store (i32.add (local.get $v_offset) (i32.const 36)) (local.get $clock))

        (local.set $v (i32.add (local.get $v) (i32.const 1)))
        (br 0)
      )
    )

    ;; 3. Render Post Effects (Delay & Reverb FX pipelines)
    (local.set $s (i32.const 0))
    (block
      (local $d_write_ptr i32)
      (local $d_read_ptr i32)
      (local $d_sample f32)
      (local $mix_mono_sample f32)
      
      (local $rv_write_ptr i32)
      (local $rv_read_ptr1 i32)
      (local $rv_read_ptr2 i32)
      (local $rv_fb f32)
      (local $rv_in f32)

      (local.set $d_write_ptr (i32.load (i32.const ${MEM_DELAY_WRITE_PTR})))
      (local.set $rv_write_ptr (i32.load (i32.const ${MEM_REVERB_WRITE_PTR})))

      (loop
        (br_if 1 (i32.ge_s (local.get $s) (local.get $samples)))
        
        (local.set $mix_l (f32.load (i32.add (i32.const ${OUTPUT_L_OFFSET}) (i32.mul (local.get $s) (i32.const 4)))))
        (local.set $mix_r (f32.load (i32.add (i32.const ${OUTPUT_R_OFFSET}) (i32.mul (local.get $s) (i32.const 4)))))

        ;; DELAY LINE PROCESSING
        (local.set $d_read_ptr (i32.sub (local.get $d_write_ptr) (i32.const 11025))) ;; delay time constant (~250ms feedback)
        (if (i32.lt_s (local.get $d_read_ptr) (i32.const 0))
          (then (local.set $d_read_ptr (i32.add (local.get $d_read_ptr) (i32.const 16384))))
        )
        (local.set $d_sample 
          (f32.load (i32.add (i32.const ${DELAY_BUFFER_OFFSET}) (i32.mul (local.get $d_read_ptr) (i32.const 4))))
        )
        
        ;; Save new feed back loop sample
        (f32.store
          (i32.add (i32.const ${DELAY_BUFFER_OFFSET}) (i32.mul (local.get $d_write_ptr) (i32.const 4)))
          (f32.add (local.get $mix_l) (f32.mul (local.get $d_sample) (f32.const 0.42)))
        )
        (local.set $d_write_ptr (i32.rem_s (i32.add (local.get $d_write_ptr) (i32.const 1)) (i32.const 16384)))

        ;; Mix dry/wet delay
        (local.set $mix_l (f32.add (local.get $mix_l) (f32.mul (local.get $d_sample) (local.get $delay_lvl))))
        (local.set $mix_r (f32.add (local.get $mix_r) (f32.mul (local.get $d_sample) (f32.mul (local.get $delay_lvl) (f32.const 0.8)))))

        ;; REVERB RESONANCE LINE
        (local.set $rv_read_ptr1 (i32.sub (local.get $rv_write_ptr) (i32.const 2399)))
        (if (i32.lt_s (local.get $rv_read_ptr1) (i32.const 0))
          (then (local.set $rv_read_ptr1 (i32.add (local.get $rv_read_ptr1) (i32.const 8192))))
        )
        
        (local.set $rv_read_ptr2 (i32.sub (local.get $rv_write_ptr) (i32.const 1733)))
        (if (i32.lt_s (local.get $rv_read_ptr2) (i32.const 0))
          (then (local.set $rv_read_ptr2 (i32.add (local.get $rv_read_ptr2) (i32.const 8192))))
        )

        (local.set $rv_fb 
          (f32.mul
            (f32.add
              (f32.load (i32.add (i32.const ${REVERB_BUFFER_OFFSET}) (i32.mul (local.get $rv_read_ptr1) (i32.const 4))))
              (f32.load (i32.add (i32.const ${REVERB_BUFFER_OFFSET}) (i32.mul (local.get $rv_read_ptr2) (i32.const 4))))
            )
            (f32.const 0.5)
          )
        )

        (local.set $rv_in (f32.mul (f32.add (local.get $mix_l) (local.get $mix_r)) (f32.const 0.35)))
        (f32.store
          (i32.add (i32.const ${REVERB_BUFFER_OFFSET}) (i32.mul (local.get $rv_write_ptr) (i32.const 4)))
          (f32.add (local.get $rv_in) (f32.mul (local.get $rv_fb) (f32.const 0.88)))
        )
        (local.set $rv_write_ptr (i32.rem_s (i32.add (local.get $rv_write_ptr) (i32.const 1)) (i32.const 8192)))

        ;; Mix dry/wet reverb
        (local.set $mix_l (f32.add (local.get $mix_l) (f32.mul (local.get $rv_fb) (local.get $reverb_lvl))))
        (local.set $mix_r (f32.add (local.get $mix_r) (f32.mul (local.get $rv_fb) (f32.mul (local.get $reverb_lvl) (f32.const 1.15)))))

        ;; Amplify by Master Gain
        (local.set $mix_l (f32.mul (local.get $mix_l) (local.get $master)))
        (local.set $mix_r (f32.mul (local.get $mix_r) (local.get $master)))

        ;; Soft limit clip checks (prevent extreme click/overflow bursts)
        (if (f32.gt (local.get $mix_l) (f32.const 0.95))
          (then (local.set $mix_l (f32.add (f32.const 0.95) (f32.mul (f32.sub (local.get $mix_l) (f32.const 0.95)) (f32.const 0.05))))))
        (if (f32.lt (local.get $mix_l) (f32.const -0.95))
          (then (local.set $mix_l (f32.add (f32.const -0.95) (f32.mul (f32.add (local.get $mix_l) (f32.const 0.95)) (f32.const 0.05))))))
        (if (f32.gt (local.get $mix_r) (f32.const 0.95))
          (then (local.set $mix_r (f32.add (f32.const 0.95) (f32.mul (f32.sub (local.get $mix_r) (f32.const 0.95)) (f32.const 0.05))))))
        (if (f32.lt (local.get $mix_r) (f32.const -0.95))
          (then (local.set $mix_r (f32.add (f32.const -0.95) (f32.mul (f32.add (local.get $mix_r) (f32.const 0.95)) (f32.const 0.05))))))

        ;; Write back finished samples
        (f32.store (i32.add (i32.const ${OUTPUT_L_OFFSET}) (i32.mul (local.get $s) (i32.const 4))) (local.get $mix_l))
        (f32.store (i32.add (i32.const ${OUTPUT_R_OFFSET}) (i32.mul (local.get $s) (i32.const 4))) (local.get $mix_r))

        (local.set $s (i32.add (local.get $s) (i32.const 1)))
        (br 0)
      )
      
      (i32.store (i32.const ${MEM_DELAY_WRITE_PTR}) (local.get $d_write_ptr))
      (i32.store (i32.const ${MEM_REVERB_WRITE_PTR}) (local.get $rv_write_ptr))
    )
  )
)
`;

export interface WasmInstanceExports {
  memory: WebAssembly.Memory;
  init_engine: (sr: number) => void;
  note_on: (note: number, velocity: number) => void;
  note_off: (note: number) => void;
  release_sustain_notes: () => void;
  render_audio: (samples: number) => void;
}

export interface CompilerResult {
  instance: WebAssembly.Instance;
  exports: WasmInstanceExports;
  assemblyText: string;
  wasmBinary: Uint8Array;
}

/**
 * Reads custom piano_engine.c (conceptually) and compiles it to fully executable WASM!
 * Runs through WABT, handling parsing and binary emission.
 */
export async function compilePianoEngine(): Promise<CompilerResult> {
  const wabtInstance = await wabt();
  
  try {
    // Compile WebAssembly Text string to intermediate module structure
    const compiledModule = wabtInstance.parseWat('piano_engine.wat', pianoEngineWat);
    
    // Emit binaries
    const binaryOutput = compiledModule.toBinary({
      log: false,
      write_debug_names: true
    });
    
    const wasmBinary = binaryOutput.buffer;
    
    // Instantiate module directly inside browser or test runner
    const wasmModule = await WebAssembly.compile(wasmBinary);
    const wasmInstance = await WebAssembly.instantiate(wasmModule, {});
    
    return {
      instance: wasmInstance,
      exports: wasmInstance.exports as unknown as WasmInstanceExports,
      assemblyText: pianoEngineWat,
      wasmBinary: wasmBinary,
    };
  } catch (error) {
    console.error('WebAssembly Compiler Compilation Failed!', error);
    throw error;
  }
}
