"""
100% FREE Local / CPU-Friendly Piper TTS Server (OHF-Voice/piper1-gpl)
for The Kannada Vlog Hive.

Runs on free CPU tiers (Hugging Face Spaces CPU Basic, Render, Railway, or your PC)
with zero GPU required. Supports:
  1. Built-in Kannada multi-speaker model: kn_IN-google-medium (45 Kannada voices)
  2. Your own custom Kannada voice model (.onnx + .onnx.json) trained with OHF-Voice/piper1-gpl

Install & run:
  pip install fastapi uvicorn piper-tts
  python scripts/piper_tts_server.py

Then set CUSTOM_TTS_URL=https://<your-space>.hf.space/tts in Studio Settings / .env
"""

import io
import os
import urllib.request
import wave
from pathlib import Path

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI(title="The Kannada Vlog Hive — Piper TTS Server")

MODEL_DIR = Path(os.environ.get("PIPER_MODEL_DIR", "./piper_models"))
MODEL_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_ONNX_URL = (
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
    "kn/kn_IN/google/medium/kn_IN-google-medium.onnx"
)
DEFAULT_JSON_URL = (
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
    "kn/kn_IN/google/medium/kn_IN-google-medium.onnx.json"
)

_voice = None


def get_voice():
    global _voice
    if _voice is not None:
        return _voice

    from piper.voice import PiperVoice

    custom_path = os.environ.get("PIPER_MODEL_PATH", "").strip()
    if custom_path and Path(custom_path).exists():
        model_path = Path(custom_path)
    else:
        model_path = MODEL_DIR / "kn_IN-google-medium.onnx"
        config_path = MODEL_DIR / "kn_IN-google-medium.onnx.json"
        if not model_path.exists():
            urllib.request.urlretrieve(DEFAULT_ONNX_URL, model_path)
        if not config_path.exists():
            urllib.request.urlretrieve(DEFAULT_JSON_URL, config_path)

    _voice = PiperVoice.load(str(model_path))
    return _voice


class TtsRequest(BaseModel):
    text: str
    language: str = "kn-IN"
    speed: float = 1.0
    speaker_id: int | None = None


@app.get("/health")
def health():
    return {"ok": True, "engine": "piper1-gpl"}


@app.post("/tts")
def synthesize(req: TtsRequest):
    clean = req.text.strip()[:3500]
    if not clean:
        raise HTTPException(status_code=400, detail="Text is required")

    voice = get_voice()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav_file:
        # length_scale < 1 speeds up speech; > 1 slows down
        length_scale = 1.0 / max(0.65, min(1.4, req.speed))
        try:
            from piper.config import SynthesisConfig

            syn_cfg = SynthesisConfig(
                speaker_id=req.speaker_id if req.speaker_id is not None else 0,
                length_scale=length_scale,
            )
            voice.synthesize_wav(clean, wav_file, syn_config=syn_cfg)
        except ImportError:
            voice.synthesize(clean, wav_file, length_scale=length_scale)

    return Response(content=buf.getvalue(), media_type="audio/wav")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
