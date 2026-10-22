"""Generate original, deterministic brass-toy award chimes (mono PCM, no external assets)."""
import math
import struct
import wave
from pathlib import Path

out = Path(__file__).resolve().parents[1] / 'games/knockdown/assets/resources/audio'
rate = 44100
for i, frequency in enumerate((523.25, 659.25, 783.99), 1):
    samples = []
    for n in range(int(rate * .72)):
        t = n / rate
        attack = min(1, t / .003)
        value = sum(amplitude * math.sin(2 * math.pi * frequency * partial * t) * math.exp(-t / decay)
                    for partial, amplitude, decay in ((1, .52, .20), (2.76, .20, .10), (5.4, .10, .045)))
        value *= attack * min(1, (.72 - t) / .04)
        samples.append(struct.pack('<h', int(max(-1, min(1, value)) * 26000)))
    with wave.open(str(out / f'star-{i}.wav'), 'wb') as audio:
        audio.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        audio.writeframes(b''.join(samples))
