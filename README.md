
# Türkçe Ses Transkripsiyon Editörü

Bu web tabanlı uygulama, içerisine yüklenen Türkçe konuşma içeren ses dosyalarının otomatik olarak transkripsiyonunu (deşifresini) çıkarır ve kelime bazında zaman hizalaması ile etiketleme imkanı sunar.

## Özellikler

- **Whisper AI API:** Yüklenen ses dosyalarından otomatik, yüksek doğrulukta Türkçe transkripsiyon üretimi.
- **Milisaniyelik Kelime Takibi:** Her kelimenin başlangıç ve bitiş saniyelerini ses dosyası ile eşleştirir.
- **İzole Kelime Oynatma:** Kelimelerin üzerine tıklandığında sadece o saniye aralığının (HTML5 Audio / Wavesurfer çekirdeği ile) pürüzsüzce çalınması.
- **Elle Edit:** Yanlış deşifre edilen kelimeleri manuel düzenleme, silme ve araya yeni kelime ekleme.
- **Hassas Zaman Ayarı:** Kelimelerin başlangıç ve bitiş saniyelerine sağ panelden salise düzeyinde (`0.01s`) ince ayar çekebilme.
- **Esnek Etiketleme (Tagging):** Analizler için kelime bazlı etiket kutusu. Yalnızca bir text kutucuğundan oluşuyor
- **Öbek Bölme (Split):** Konuşma öbeklerini (segment) ses grafiği üzerindeki imlecin bulunduğu noktadan ikiye bölebilme.
- **Dışa Aktarım (Export):** Cümle bazlı transkripsiyonu ve kelime üzerindeki etiketleri zaman damgalarıyla birlikte `.json` formatında indirme.

---

## 🛠️ Kurulum ve Çalıştırma

Proje **Frontend (React)** ve **Backend (FastAPI)** olmak üzere iki ana katmandan oluşmaktadır.

### 1. Ön Gereksinimler
**Node.js** ve **Python 3.8+** sürümleri kurulu olmalı.

### 2. Arayüz (Frontend) Kurulumu
Projenin ana dizinindeyken bağımlılıkları yükleyin ve yerel geliştirme sunucusunu (Vite/React) başlatın:

```bash
# Bağımlılıkları yükleyin (İlk kurulumda bir kez)
npm install

# Yerel sunucuyu başlatın
npm run dev

# Backend klasörüne geçiş yapın
cd backend

# Gerekli kütüphaneleri yükleyin (İlk kurulumda bir kez - Örn: FastAPI, Uvicorn vb.)
pip install -r requirements.txt

# API bağlantısını ve yerel sunucuyu başlatın
uvicorn main:app --reload


## Klasör yapısı

├── backend/
│   ├── main.py            # FastAPI uygulama merkezi ve Whisper entegrasyonu
│   └── requirements.txt   # Python bağımlılık listesi
├── src/
│   ├── components/
│   └── AudioWaveformEditor.jsx  # Ana editör arayüzü 
├── package.json           # Node.js bağımlılıkları ve scriptler
└── README.md