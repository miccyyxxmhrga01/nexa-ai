"""Optional offline smoke check with installed Piper/Whisper models (no enrollment)."""
import io
import os
import re
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ["NEXA_STT_DEVICE"] = "cpu"
os.environ["HF_HUB_OFFLINE"] = "1"
import server

failures = []


def synthesize(phrase, voice="en_US-ryan-medium"):
    wav = server._synthesize(phrase, voice, "calm")
    with wave.open(io.BytesIO(wav)) as recording:
        rate = recording.getframerate()
        audio = np.frombuffer(recording.readframes(recording.getnframes()), dtype="<i2").astype(np.float32) / 32768
    positions = np.arange(int(len(audio) * 16000 / rate)) * rate / 16000
    audio = np.interp(positions, np.arange(len(audio)), audio).astype(np.float32)
    return audio


def normalized(text):
    return re.sub(r"[^\w\s]", "", text.lower()).split()


def check(label, audio, expected, hint=None):
    # Wake recordings finish after 1.8 s of silence in the browser.
    audio = server.louder(np.pad(audio, (8000, 28800 if hint else 16000)))
    text, _, model = server._transcribe(audio, accurate=True, hint=hint, wake_only=hint == "Axis")
    print(f"{label}: {expected!r} -> {text!r} ({model})", flush=True)
    if normalized(text) != normalized(expected):
        failures.append(f"{label}: expected {expected!r}, heard {text!r}")


for phrase in ("What time is it?", "Open the calculator please.", "Tell me an interesting story about the ocean.",
               "Please don't close the browser. Keep it open."):
    check("clear speech", synthesize(phrase), phrase)

for phrase in ("Axis", "Hey Axis"):
    check("wake call", synthesize(phrase, server.VOICE_NAME), phrase, hint="Axis")
check("US wake call", synthesize("Hey Axis"), "Hey Axis", hint="Axis")

phrase = "Open the calculator please."
check("quiet microphone", synthesize(phrase) * 0.015, phrase)
check("British voice", synthesize(phrase, "en_GB-alan-medium"), phrase)
first, second = "Tell me about the ocean.", "Then explain why it is blue."
paused = np.concatenate((synthesize(first), np.zeros(22400, np.float32), synthesize(second)))
check("1.4 second pause", paused, f"{first} {second}")

text, _, _ = server._transcribe(np.zeros(32000, np.float32), accurate=True)
assert not text, "Silence produced a transcript"
noise = np.random.default_rng(7).normal(0, 0.005, 32000).astype(np.float32)
text, _, _ = server._transcribe(noise, accurate=True, hint="Axis")
assert not text, "Background noise produced a transcript"
for name, background in (
    ("room noise", np.random.default_rng(8).normal(0, 0.004, 64000).astype(np.float32)),
    ("steady hum", (0.005 * np.sin(2 * np.pi * 60 * np.arange(64000) / 16000)).astype(np.float32)),
):
    assert server.speech_activity(background)["speech_samples"] == 0, f"{name} detected as speech"
request = np.pad(synthesize("Hey Axis, open Chrome."), (8000, 40000))
request += np.random.default_rng(9).normal(0, 0.004, len(request)).astype(np.float32)
window = request[-64000:]
activity = server.speech_activity(window)
assert activity["speech_samples"] >= 4800, "The request was not detected"
assert len(window) - activity["last_speech_end"] >= 28800, "Room noise concealed the pause"
print("Speech detection with room noise passed.", flush=True)
assert not failures, "\n".join(failures)
print("Offline speech smoke check passed.")
