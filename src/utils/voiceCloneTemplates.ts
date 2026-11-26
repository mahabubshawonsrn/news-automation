// Ready-to-run Free GPU Server templates for Google Colab (T4 GPU), HuggingFace Spaces, and RunPod
// Uses Banglabox/chatterbox-bangla-tts (MIT License, 100% Ungated, No HF Token Required, Zero-Shot Bangla Voice Cloning)

export const COLAB_CELL_SETUP_BASH = `!apt-get -qq update && apt-get -qq install -y ffmpeg git-lfs wget
!git lfs install
!rm -rf /content/banglabox
!git clone --depth 1 https://huggingface.co/Banglabox/chatterbox-bangla-tts /content/banglabox
!git -C /content/banglabox lfs pull
!ln -sfn /content/banglabox/checkpoint/adapter /content/banglabox/adapter
!cp -f /content/banglabox/checkpoint/NEW_VOCAB_SIZE.txt /content/banglabox/NEW_VOCAB_SIZE.txt
!pip install -q conformer==0.3.2 diffusers==0.29.0 einops==0.8.2 omegaconf==2.3.1 peft==0.17.1 s3tokenizer==0.3.0 resemble-perth soundfile librosa safetensors accelerate transformers==4.46.3 tokenizers==0.20.3 bnnumerizer bnunicodenormalizer fastapi uvicorn
!wget -q -O /usr/local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
!chmod +x /usr/local/bin/cloudflared
print("Setup complete! Running server in next cell...")`;

export const COLAB_CELL_SERVER_PYTHON = `import os, sys, re, time, base64, tempfile, threading, subprocess
import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from typing import Optional
import uvicorn

sys.path.insert(0, "/content/banglabox/inference")
sys.path.insert(0, "/content/banglabox")
from infer import BanglaTTS

print("Loading Banglabox Bangla Zero-Shot Voice Cloning Model on", "GPU" if torch.cuda.is_available() else "CPU", "...")
tts_engine = BanglaTTS("/content/banglabox")
print("Model loaded cleanly! Sample rate:", tts_engine.sr)

app = FastAPI(title="Potrica Free Bangla Voice Clone Server")

class TTSRequest(BaseModel):
    text: str
    language: str = "bn"
    speaker_wav_base64: Optional[str] = None
    reference_audio_base64: Optional[str] = None
    ref_text: Optional[str] = None
    speed: float = 1.0

def split_bangla_sentences(text: str, max_chars: int = 180):
    parts = [p.strip() for p in re.split(r"(?<=[।!?\\n])\\s+", text.strip()) if p.strip()]
    chunks, cur = [], ""
    for p in parts:
        if len(cur) + len(p) + 1 <= max_chars:
            cur = (cur + " " + p).strip()
        else:
            if cur:
                chunks.append(cur)
            cur = p
    if cur:
        chunks.append(cur)
    return chunks or [text.strip()[:max_chars]]

@app.get("/health")
def health():
    return {
        "ok": True,
        "engine": "Banglabox-Chatterbox-Bangla",
        "device": tts_engine.device,
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU",
    }

@app.post("/tts")
def synthesize(req: TTSRequest):
    ref_b64 = req.speaker_wav_base64 or req.reference_audio_base64
    if not ref_b64:
        raise HTTPException(status_code=400, detail="speaker_wav_base64 is required")

    clean_b64 = re.sub(r"^data:[^;]+;base64,", "", ref_b64.strip())
    try:
        raw_bytes = base64.b64decode(clean_b64)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid base64 audio: {e}")

    with tempfile.TemporaryDirectory() as tmpdir:
        raw_in = os.path.join(tmpdir, "input_demo.bin")
        ref_wav = os.path.join(tmpdir, "ref_24k.wav")
        out_wav = os.path.join(tmpdir, "output.wav")

        with open(raw_in, "wb") as f:
            f.write(raw_bytes)

        # Normalize any MP3/M4A/WEBM/WAV upload to clean 24kHz mono WAV (first 20s)
        subprocess.run(
            ["ffmpeg", "-y", "-i", raw_in, "-ar", "24000", "-ac", "1", "-t", "20", ref_wav],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        chunks = split_bangla_sentences(req.text)
        pause = np.zeros(int(tts_engine.sr * 0.18), dtype=np.float32)
        segments = []
        for idx, chunk in enumerate(chunks):
            wav, sr = tts_engine.tts(chunk, ref_wav, trim=True, best_of=1)
            segments.append(np.asarray(wav, dtype=np.float32))
            if idx < len(chunks) - 1:
                segments.append(pause)

        final_audio = np.concatenate(segments) if segments else np.zeros(2400, dtype=np.float32)
        sf.write(out_wav, final_audio, samplerate=tts_engine.sr)
        with open(out_wav, "rb") as f:
            wav_bytes = f.read()

    return Response(content=wav_bytes, media_type="audio/wav")

def run_api():
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="warning")

threading.Thread(target=run_api, daemon=True).start()
time.sleep(2)

print("\\nStarting Cloudflare Public Tunnel... Waiting for URL...")
proc = subprocess.Popen(
    ["cloudflared", "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8000"],
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
)
for line in proc.stdout:
    m = re.search(r"https://[a-zA-Z0-9-]+\\.trycloudflare\\.com", line)
    if m:
        print("=" * 68)
        print("COPY THIS URL INTO POTRICA STUDIO -> Free GPU Server URL:")
        print(f"  {m.group(0)}/tts")
        print("=" * 68)
        sys.stdout.flush()
`;

export const COLAB_FASTAPI_PYTHON = `# Step 1 (Run in terminal or Colab Cell 1):
${COLAB_CELL_SETUP_BASH}

# Step 2 (Run in Colab Cell 2 / GPU Pod):
${COLAB_CELL_SERVER_PYTHON}`;

export const HUGGINGFACE_SPACE_APP_PY = `# HuggingFace Space (Gradio + Banglabox Bangla Chatterbox TTS - Ungated & MIT)
# Create a Space at https://huggingface.co/new-space (SDK: Gradio)
import os, subprocess, sys
import gradio as gr
import numpy as np

if not os.path.exists("banglabox"):
    subprocess.run(["git", "lfs", "install"], check=True)
    subprocess.run(["git", "clone", "--depth", "1", "https://huggingface.co/Banglabox/chatterbox-bangla-tts", "banglabox"], check=True)
    os.symlink(os.path.abspath("banglabox/checkpoint/adapter"), os.path.abspath("banglabox/adapter"))
    subprocess.run(["cp", "banglabox/checkpoint/NEW_VOCAB_SIZE.txt", "banglabox/NEW_VOCAB_SIZE.txt"], check=True)

sys.path.insert(0, os.path.abspath("banglabox/inference"))
sys.path.insert(0, os.path.abspath("banglabox"))
from infer import BanglaTTS

tts = BanglaTTS(os.path.abspath("banglabox"))

def clone_bangla(text: str, ref_audio_path: str, _unused_transcript: str = ""):
    if not text or not ref_audio_path:
        raise gr.Error("Provide Bangla text and a 10-20s demo audio file.")
    wav, sr = tts.tts(text, ref_audio_path, trim=True, best_of=1)
    return (sr, np.asarray(wav, dtype=np.float32))

demo = gr.Interface(
    fn=clone_bangla,
    inputs=[
        gr.Textbox(label="Bangla Script"),
        gr.Audio(type="filepath", label="Demo Reference Voice (10-20s)"),
        gr.Textbox(label="Optional Transcript (not required)", value=""),
    ],
    outputs=gr.Audio(label="Cloned Bangla Voice"),
    title="Potrica Bangla Zero-Shot Voice Cloner (Ungated)",
)

demo.launch()
`;

export const HUGGINGFACE_REQUIREMENTS_TXT = `conformer==0.3.2
diffusers==0.29.0
einops==0.8.2
librosa==0.11.0
omegaconf==2.3.1
peft==0.17.1
s3tokenizer==0.3.0
resemble-perth
safetensors==0.5.3
soundfile==0.13.1
tokenizers==0.20.3
transformers==4.46.3
accelerate==1.14.0
bnnumerizer
bnunicodenormalizer
gradio>=4.44.0
`;

function toNotebookLines(source: string): string[] {
  const lines = source.split('\n');
  return lines.map((line, i) => (i < lines.length - 1 ? line + '\n' : line));
}

export function buildColabNotebookJson(): string {
  const notebook = {
    nbformat: 4,
    nbformat_minor: 0,
    metadata: {
      colab: {
        provenance: [],
        gpuType: 'T4',
      },
      kernelspec: {
        name: 'python3',
        display_name: 'Python 3',
      },
      accelerator: 'GPU',
    },
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: toNotebookLines(
          [
            '# Potrica News — Free $0 Bangla Zero-Shot Voice Cloning Server (Google Colab T4 GPU)',
            '',
            'Uses **Banglabox/chatterbox-bangla-tts** (MIT License · 100% Ungated · No HuggingFace Token Needed · Works Directly with Bengali Unicode & Numbers).',
            '',
            '### How to Run (2 Minutes):',
            '1. Click **Runtime → Change runtime type → T4 GPU** (Save).',
            '2. Click **Runtime → Run all**.',
            '3. Wait ~2 minutes for setup + model download. Look at Cell 3 output for your `https://xxxx.trycloudflare.com/tts` URL.',
            '4. Paste that URL into **Potrica Shorts Studio → Free GPU Server URL**, click **Test**, and clone any real human voice!',
          ].join('\n')
        ),
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: toNotebookLines(COLAB_CELL_SETUP_BASH),
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: toNotebookLines(COLAB_CELL_SERVER_PYTHON),
      },
    ],
  };

  return JSON.stringify(notebook, null, 2);
}
