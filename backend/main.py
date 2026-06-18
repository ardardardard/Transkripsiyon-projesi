import os
import uuid
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel

app = FastAPI()

# CORS Ayarı: Önemli! Frontend (React) farklı bir porttan (5173) 
# buraya (8000) istek atacağı için güvenliği esnetmemiz gerekir.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Gerçek projede sadece React'in adresine izin verilir
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Yapay zeka modelini belleğe yüklüyoruz. 
# Bilgisayarın çok yorulmaması için en küçük model olan "tiny" veya "base" seçebiliriz.
# Türkçe için "base" modeli hız/doğruluk açısından harika bir başlangıçtır.
print("Yaypay Zeka Modeli Yükleniyor (Bu biraz zaman alabilir)...")
model = WhisperModel("base", device="cpu", compute_type="int8")
print("Model Başarıyla Yüklendi!")

@app.post("/api/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    temp_filename = f"temp_{uuid.uuid4().hex}{os.path.splitext(file.filename)[1]}"
    
    try:
        with open(temp_filename, "wb") as f:
            content = await file.read()
            f.write(content)
        
        # word_timestamps=True parametresi her kelimenin saniyesini hesaplar
        segments_generator, info = model.transcribe(
            temp_filename, 
            language="tr", 
            beam_size=5,
            word_timestamps=True # <-- KRİTİK AYAR: Kelime zamanlamasını açtık
        )
        
        output_segments = []
        for index, seg in enumerate(segments_generator):
            speaker_label = f"Konuşmacı {1 if index % 3 == 0 else 2}"
            
            # Bu cümlenin altındaki tüm kelimeleri ve saniyelerini topluyoruz
            words_list = []
            if seg.words:
                for w in seg.words:
                    words_list.append({
                        "word": w.word.strip(),
                        "start": round(w.start, 2),
                        "end": round(w.end, 2)
                    })
            
            output_segments.append({
                "id": f"chunk_{index + 1}_{uuid.uuid4().hex[:4]}",
                "start": round(seg.start, 2),
                "end": round(seg.end, 2),
                "text": seg.text.strip(),
                "speaker": speaker_label,
                "words": words_list # <-- Yeni alan: Cümlenin içindeki kelime haritası
            })
            
        return {
            "filename": file.filename,
            "duration": round(info.duration, 2),
            "segments": output_segments
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if os.path.exists(temp_filename):
            os.remove(temp_filename)