#!/usr/bin/env python3
"""Synthesise the Telugu test sentences with macOS 'say' (voice Geeta), add noise, decode with Vosk small-te 0.42
in two modes (free-form, and the app's grammar), and write transcripts to out/<run>.json.

  python3 decode.py <vosk-model-dir> <grammar.json> <run-name>

SYNTHETIC AUDIO: a single TTS voice is not real speakers. Use this to compare engine settings, never as a field claim.
Needs: macOS say + afconvert, python packages vosk and numpy.
"""
import json, os, subprocess, sys, time, wave
import numpy as np
from vosk import Model, KaldiRecognizer, SetLogLevel

SetLogLevel(-1)
HERE = os.path.dirname(os.path.abspath(__file__))
model_dir, grammar_path, run = sys.argv[1], sys.argv[2], sys.argv[3]
data = json.load(open(os.path.join(HERE, 'dataset.json')))
grammar = json.load(open(grammar_path))
cache = os.path.join(HERE, 'out', 'audio')
os.makedirs(cache, exist_ok=True)
model = Model(model_dir)
rng = np.random.default_rng(7)

def synth(text, rate, idx):
    wav = os.path.join(cache, f'{idx}_{rate}.wav')
    if not os.path.exists(wav):
        aiff = wav[:-4] + '.aiff'
        subprocess.run(['say', '-v', 'Geeta', '-r', str(rate), '-o', aiff, text], check=True)
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', aiff, wav], check=True)
        os.remove(aiff)
    with wave.open(wav) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)

def with_noise(x, snr_db):
    if snr_db is None:
        return x
    p = np.mean(x ** 2) + 1e-9
    n = rng.normal(0, np.sqrt(p / (10 ** (snr_db / 10))), x.shape)
    pad = np.zeros(8000, dtype=np.float32)  # half a second of room tone either side
    return np.concatenate([pad + rng.normal(0, np.sqrt(p) * 0.02, 8000), x + n, pad])

def decode(x, use_grammar):
    rec = KaldiRecognizer(model, 16000, json.dumps(grammar, ensure_ascii=False)) if use_grammar else KaldiRecognizer(model, 16000)
    pcm = np.clip(x, -32768, 32767).astype(np.int16).tobytes()
    t0 = time.perf_counter()
    for i in range(0, len(pcm), 8000):
        rec.AcceptWaveform(pcm[i:i + 8000])
    text = json.loads(rec.FinalResult()).get('text', '')
    return text, round((time.perf_counter() - t0) * 1000)

rows = []
conds = [(175, None), (150, 15), (210, 10)]  # (speaking rate words/min, SNR dB or clean)
idx = 0
for group in ('emergency', 'normal', 'normal_heldout'):
    for text in data[group]:
        idx += 1
        for rate, snr in conds:
            x = with_noise(synth(text, rate, idx), snr)
            for mode in ('free', 'grammar'):
                heard, ms = decode(x, mode == 'grammar')
                rows.append({'group': group, 'text': text, 'rate': rate, 'snr': snr, 'mode': mode, 'heard': heard, 'ms': ms, 'audio_s': round(len(x) / 16000, 2)})
json.dump({'run': run, 'model': os.path.basename(model_dir.rstrip('/')), 'voice': 'macOS Geeta (te_IN), synthetic', 'rows': rows},
          open(os.path.join(HERE, 'out', f'{run}.json'), 'w'), ensure_ascii=False, indent=1)
print(f'{len(rows)} decodes written to out/{run}.json')
