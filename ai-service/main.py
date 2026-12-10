from fastapi import FastAPI, UploadFile, File, HTTPException
from PIL import Image
import io, hashlib
import imagehash
import numpy as np

app = FastAPI(title="SchoolTruth AI Service", version="1.0.0")

@app.get("/health")
def health():
    return {"status":"ok","service":"schooltruth-ai"}

@app.post("/analyze")
async def analyze(file: UploadFile = File(...)):
    if file.content_type not in ["image/jpeg","image/png","image/webp"]:
        raise HTTPException(400, "Only JPG, PNG and WebP images are accepted")
    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "Image too large")
    try:
        image = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(400, "Invalid image")
    # Baseline quality checks; this does not infer facility functionality.
    width, height = image.size
    phash = str(imagehash.phash(image))
    arr = np.asarray(image.resize((64,64)), dtype=np.float32)
    brightness = float(arr.mean())
    # Deliberately conservative initial output: classification is marked unknown
    # until a validated, trained school-infrastructure model is configured.
    return {
        "imageHash": phash,
        "predictedCategory": "NEEDS_HUMAN_CLASSIFICATION",
        "confidence": 0.0,
        "damageClass": "NOT_ASSESSED",
        "anomalyScore": 0.0,
        "explanation": f"Image received ({width}x{height}); quality metadata checked. A validated infrastructure model is not configured, so no damage or functionality conclusion is made. Perceptual hash: {phash}; mean brightness: {brightness:.1f}.",
        "modelVersion": "baseline-quality-check-1.0"
    }
