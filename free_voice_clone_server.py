"""
100% FREE Open-Source Voice Cloning Server for The Kannada Vlog Hive
Run on Google Colab (Free T4 GPU) or Hugging Face Spaces (Free CPU/GPU)
to clone your own Kannada voice sample at $0.00 cost.

Usage on Google Colab:
  !pip install fastapi uvicorn TTS soundfile
  # Start this server on port 8000 and expose it via cloudflared:
  # !wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
  # !chmod +x cloudflared-linux-amd64 && ./cloudflared-linux-amd64 tunnel --url http://localhost:8000
  # Copy the generated https://*.trycloudflare.com/tts URL into CUSTOM_TTS_URL in your .env
"""

import base64
import io
import os
import tempfile
from typing import Optional

from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

app = FastAPI(title="Free Kannada Voice Clone Server (XTTS-v2)")

_tts_model = None


def get_model():
    global _tts_model
    if _tts_model is None:
        from TTS.api import TTS

        # Coqui XTTS-v2 supports zero-shot voice cloning from a 6-30s WAV/MP3 sample
        os.environ["COQUI_TOS_AGREED"] = "1"
        _tts_model = TTS("tts_models/multilingual/multi-dataset/xtts_v2")
    return _tts_model


class TtsRequest(BaseModel):
    text: str
    language: str = "kn-IN"
    speed: float = 1.0
    sampleReferenceUrl: Optional[str] = None
    sampleReferenceBase64: Optional[str] = None


@app.post("/tts")
def synthesize(req: TtsRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text is required")
    if not req.sampleReferenceBase64:
        raise HTTPException(
            status_code=400,
            detail="sampleReferenceBase64 is required for zero-shot voice cloning.",
        )

    raw_b64 = req.sampleReferenceBase64.split(",")[-1]
    sample_bytes = base64.b64decode(raw_b64)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as ref_file:
        ref_file.write(sample_bytes)
        ref_path = ref_file.name

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as out_file:
        out_path = out_file.name

    try:
        model = get_model()
        lang_code = "en" if req.language.startswith("en") else "hi"
        # Note: XTTS-v2 supports English/Hindi/multilingual phonetics;
        # swap in AI4Bharat IndicF5 here if deploying specifically for native Kannada prosody.
        model.tts_to_file(
            text=req.text.strip()[:3500],
            speaker_wav=ref_path,
            language=lang_code,
            file_path=out_path,
            speed=max(0.75, min(1.3, req.speed)),
        )
        with open(out_path, "rb") as f:
            wav_bytes = f.read()
        return Response(content=wav_bytes, media_type="audio/wav")
    finally:
        for p in (ref_path, out_path):
            if os.path.exists(p):
                os.remove(p)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
