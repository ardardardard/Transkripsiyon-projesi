import React, { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin from 'wavesurfer.js/dist/plugins/regions.js';
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.js';

const AudioWaveformEditor = () => {
  const waveformRef = useRef(null);
  const wavesurferRef = useRef(null);
  const regionsPluginRef = useRef(null);
  
  const listContainerRef = useRef(null);
  const segmentRefs = useRef({});

  const [isPlaying, setIsPlaying] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(30); 
  const [segments, setSegments] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [lastActiveSegmentId, setLastActiveSegmentId] = useState(null);
  const [selectedWords, setSelectedWords] = useState([]);

  const speakerColors = {
    'Konuşmacı 1': 'rgba(66, 153, 225, 0.12)',
    'Konuşmacı 2': 'rgba(72, 187, 120, 0.12)',
    'Konuşmacı 3': 'rgba(237, 137, 54, 0.12)',
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (wavesurferRef.current) {
          wavesurferRef.current.playPause();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (wavesurferRef.current) wavesurferRef.current.destroy();

    const ws = WaveSurfer.create({
      container: waveformRef.current,
      waveColor: '#cbd5e0',       
      progressColor: '#4299e1',   
      cursorColor: '#e53e3e',     
      cursorWidth: 2,
      minPxPerSec: zoomLevel,     
      autoCenter: true,
      fillParent: false,
      height: 125,                
      barWidth: 2,                
      barGap: 1
    });

    const regionsPlugin = ws.registerPlugin(RegionsPlugin.create());
    ws.registerPlugin(TimelinePlugin.create({
      height: 25,
      timeInterval: 1,
      primaryLabelInterval: 5,
      secondaryLabelInterval: 1,
      style: { fontSize: '11px', color: '#718096', fontFamily: 'monospace' }
    }));
    
    wavesurferRef.current = ws;
    regionsPluginRef.current = regionsPlugin;

    const audioUrl = URL.createObjectURL(file);
    ws.load(audioUrl);

    const formData = new FormData();
    formData.append('file', file);

    try {
      console.log("Ses deşifre ediliyor...");
      const response = await fetch('http://127.0.0.1:8000/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      
      const enrichedSegments = data.segments.map(seg => ({
        ...seg,
        words: seg.words.map(w => ({ 
          ...w, 
          tags: ''
        }))
      }));

      setSegments(enrichedSegments);
      
      enrichedSegments.forEach((seg) => {
        regionsPlugin.addRegion({
          id: seg.id,
          start: seg.start,
          end: seg.end,
          color: speakerColors[seg.speaker] || 'rgba(113, 128, 150, 0.12)', 
          drag: true,    
          resize: true   
        });
      });

    } catch (error) {
      alert("Backend bağlantı hatası!");
    }

    regionsPlugin.on('region-updated', (region) => {
      setSegments((prev) =>
        prev.map((seg) =>
          seg.id === region.id
            ? { ...seg, start: Math.round(region.start * 100) / 100, end: Math.round(region.end * 100) / 100 }
            : seg
        )
      );
    });

    ws.on('timeupdate', () => {
      setCurrentTime(ws.getCurrentTime());
    });

    ws.on('seeking', () => {
      setCurrentTime(ws.getCurrentTime());
    });

    ws.on('play', () => setIsPlaying(true));
    ws.on('pause', () => {
      setIsPlaying(false);
    });
  };

  useEffect(() => {
    const activeSeg = segments.find(seg => currentTime >= seg.start && currentTime <= seg.end);
    if (activeSeg && activeSeg.id !== lastActiveSegmentId) {
      setLastActiveSegmentId(activeSeg.id);
      const targetElement = segmentRefs.current[activeSeg.id];
      if (targetElement && listContainerRef.current) {
        targetElement.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }
    }
  }, [currentTime, segments, lastActiveSegmentId]);

  useEffect(() => {
    if (wavesurferRef.current) wavesurferRef.current.zoom(zoomLevel);
  }, [zoomLevel]);

  const handleWordClick = (targetSeg, targetWordIdx) => {
    if (!wavesurferRef.current) return;
    const targetWord = targetSeg.words[targetWordIdx];
    
    // Çekirdek ses motoru güncel saniyelere göre izole oynatır
    wavesurferRef.current.play(targetWord.start, targetWord.end);
    
    refreshSelectedPanel(targetSeg.id, targetWord.start, targetWord.end);
  };

  const refreshSelectedPanel = (currentSegId, wStart, wEnd) => {
    const overlapped = [];
    segments.forEach(seg => {
      seg.words.forEach((w, idx) => {
        const isOverlapped = (wStart < w.end && wEnd > w.start);
        if (isOverlapped || (seg.id === currentSegId && w.start === wStart && w.end === wEnd)) {
          overlapped.push({
            segId: seg.id,
            wordIdx: idx,
            word: w.word,
            start: w.start,
            end: w.end,
            tags: w.tags,
            speaker: seg.speaker
          });
        }
      });
    });
    setSelectedWords(overlapped);
  };

  const handleWordTextChange = (segId, wordIdx, newText) => {
    setSegments(prev => prev.map(seg => {
      if (seg.id !== segId) return seg;
      const newWords = [...seg.words];
      newWords[wordIdx].word = newText;
      return { ...seg, words: newWords };
    }));

    setSelectedWords(prev => prev.map(item => {
      if (item.segId === segId && item.wordIdx === wordIdx) {
        return { ...item, word: newText };
      }
      return item;
    }));
  };

  // ⏱️ MANUEL ZAMAN EDİTLEME: Başlangıç veya Bitiş Saniyesini Değiştirme
  const handleWordTimeChange = (segId, wordIdx, timeKey, newValue) => {
    const parsedValue = parseFloat(newValue) || 0;

    setSegments(prev => prev.map(seg => {
      if (seg.id !== segId) return seg;
      const newWords = [...seg.words];
      newWords[wordIdx][timeKey] = Math.round(parsedValue * 100) / 100; // 2 basamak hassasiyet
      return { ...seg, words: newWords };
    }));

    setSelectedWords(prev => prev.map(item => {
      if (item.segId === segId && item.wordIdx === wordIdx) {
        return { ...item, [timeKey]: Math.round(parsedValue * 100) / 100 };
      }
      return item;
    }));
  };

  const deleteWord = (segId, wordIdx) => {
    setSegments(prev => prev.map(seg => {
      if (seg.id !== segId) return seg;
      const newWords = seg.words.filter((_, idx) => idx !== wordIdx);
      return { ...seg, words: newWords };
    }));
    setSelectedWords([]);
  };

  const insertWordAfter = (segId, wordIdx) => {
    const targetSeg = segments.find(s => s.id === segId);
    if (!targetSeg) return;
    const targetWord = targetSeg.words[wordIdx];

    const newWordItem = {
      word: 'YeniKelime',
      start: targetWord.end,
      end: targetWord.end + 0.40,
      tags: ''
    };

    setSegments(prev => prev.map(seg => {
      if (seg.id !== segId) return seg;
      const newWords = [...seg.words];
      newWords.splice(wordIdx + 1, 0, newWordItem);
      return { ...seg, words: newWords };
    }));

    setSelectedWords([]);
  };

  const splitChunk = (targetSeg) => {
    if (!wavesurferRef.current) return;
    const clickTime = wavesurferRef.current.getCurrentTime();

    if (clickTime <= targetSeg.start || clickTime >= targetSeg.end) {
      alert("İmleç öbeğin sınırları içinde olmalıdır!");
      return;
    }

    const acousticSplitPoint = Math.round(clickTime * 100) / 100;
    let leftWords = [];
    let rightWords = [];

    targetSeg.words.forEach((w) => {
      if (clickTime > w.end) {
        leftWords.push(w);
      } else {
        rightWords.push(w);
      }
    });

    if (leftWords.length === 0 || rightWords.length === 0) {
      alert("Kelime sınırları hesaplanamadı.");
      return;
    }

    const chunkA = {
      id: `${targetSeg.id}_a_${Math.random().toString(36).substr(2, 4)}`,
      start: targetSeg.start,
      end: acousticSplitPoint,
      text: leftWords.map(w => w.word).join(' '),
      speaker: targetSeg.speaker,
      words: leftWords
    };

    const chunkB = {
      id: `${targetSeg.id}_b_${Math.random().toString(36).substr(2, 4)}`,
      start: acousticSplitPoint,
      end: targetSeg.end,
      text: rightWords.map(w => w.word).join(' '),
      speaker: targetSeg.speaker,
      words: rightWords
    };

    setSegments((prev) => {
      const index = prev.findIndex(s => s.id === targetSeg.id);
      const newSegments = [...prev];
      newSegments.splice(index, 1, chunkA, chunkB);
      return newSegments;
    });

    const regions = regionsPluginRef.current.getRegions();
    const oldRegion = regions.find(r => r.id === targetSeg.id);
    if (oldRegion) oldRegion.remove();

    const color = speakerColors[targetSeg.speaker] || 'rgba(113, 128, 150, 0.12)';
    regionsPluginRef.current.addRegion({ id: chunkA.id, start: chunkA.start, end: chunkA.end, color, drag: true, resize: true });
    regionsPluginRef.current.addRegion({ id: chunkB.id, start: chunkB.start, end: chunkB.end, color, drag: true, resize: true });
    
    setSelectedWords([]);
  };

  const handleSpeakerChange = (id, newSpeaker) => {
    setSegments((prev) => prev.map((seg) => (seg.id === id ? { ...seg, speaker: newSpeaker } : seg)));
    const region = regionsPluginRef.current.getRegions().find(r => r.id === id);
    if (region) region.setOptions({ color: speakerColors[newSpeaker] });
  };

  const updateWordTagInPanel = (segId, wordIdx, value) => {
    setSegments(prev => prev.map(seg => {
      if (seg.id !== segId) return seg;
      const newWords = [...seg.words];
      newWords[wordIdx].tags = value;
      return { ...seg, words: newWords };
    }));

    setSelectedWords(prev => prev.map(item => {
      if (item.segId === segId && item.wordIdx === wordIdx) {
        return { ...item, tags: value };
      }
      return item;
    }));
  };

  const exportTranscription = () => {
    if (segments.length === 0) return;
    const exportData = segments.map(seg => ({
      konusmaci: seg.speaker,
      baslangic: seg.start,
      bitis: seg.end,
      metin: seg.words.map(w => w.word).join(' ')
    }));
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'konusma_transkripsiyonu.json';
    a.click();
  };

  const exportTaggedWords = () => {
    if (segments.length === 0) return;
    let allWords = [];
    segments.forEach(seg => {
      seg.words.forEach(w => {
        allWords.push({
          kelime: w.word,
          konusmaci: seg.speaker,
          baslangic: w.start,
          bitis: w.end,
          etiketler: w.tags || ''
        });
      });
    });
    const blob = new Blob([JSON.stringify(allWords, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'taglenen_kelime_verisi.json';
    a.click();
  };

  return (
    <div style={{ width: '100%', height: '100vh', backgroundColor: '#f7fafc', fontFamily: 'sans-serif', boxSizing: 'border-box', overflow: 'hidden' }}>
      
      {/* ÜST BAR CONTROLLERİ */}
      <div style={{ display: 'flex', gap: '25px', alignItems: 'center', height: '65px', padding: '0 30px', backgroundColor: '#ffffff', borderBottom: '1px solid #e2e8f0', boxSizing: 'border-box' }}>
        <input type="file" accept="audio/*" onChange={handleFileChange} style={{ fontSize: '13px' }} />
        
        <button onClick={() => wavesurferRef.current?.playPause()} style={{ padding: '8px 16px', backgroundColor: '#3182ce', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '500' }}>
          {isPlaying ? '⏸️ Durdur' : '▶️ Oynat'}
        </button>
        
        <span style={{ fontSize: '14px', fontFamily: 'monospace', backgroundColor: '#edf2f7', padding: '6px 12px', borderRadius: '4px', color: '#4a5568' }}>
          ⏱️ Zaman: {currentTime.toFixed(2)}s
        </span>

        {segments.length > 0 && (
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={exportTranscription} style={{ padding: '8px 14px', backgroundColor: '#48bb78', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}>
              📤 Konuşmayı Aktar
            </button>
            <button onClick={exportTaggedWords} style={{ padding: '8px 14px', backgroundColor: '#38b2ac', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '500' }}>
              🏷️ Etiketli Kelimeleri Aktar
            </button>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginLeft: 'auto' }}>
          <span style={{ fontSize: '13px', color: '#718096' }}>🔍 Zoom:</span>
          <input type="range" min="10" max="100" value={zoomLevel} onChange={(e) => setZoomLevel(Number(e.target.value))} />
        </div>
      </div>

      {/* ÇİFT PANELLİ ANA GÖVDE */}
      <div style={{ display: 'flex', width: '100%', height: 'calc(100vh - 65px)', overflow: 'hidden' }}>
        
        {/* SOL PANEL */}
        <div style={{ width: '75%', height: '100%', display: 'flex', flexDirection: 'column', padding: '25px', boxSizing: 'border-box', borderRight: '1px solid #e2e8f0' }}>
          
          {/* SES GRAFİĞİ TAŞIYICI DIŞ KUTUSU */}
          <div style={{ width: '100%', overflowX: 'auto', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px', marginBottom: '20px', flexShrink: 0 }}>
            <div ref={waveformRef} style={{ width: '100%', display: 'block' }} />
          </div>

          {/* 📜 İZOLE SCROLL EDİLEBİLİR METİN LİSTESİ */}
          <div 
            ref={listContainerRef}
            style={{ 
              flexGrow: 1, 
              overflowY: 'auto',  
              paddingRight: '10px',
              paddingBottom: '120px', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '16px',
              scrollPaddingTop: '5px'
            }}
          >
            {segments.map((seg) => {
              const isSegmentActive = currentTime >= seg.start && currentTime <= seg.end;
              return (
                <div 
                  key={seg.id} 
                  ref={el => segmentRefs.current[seg.id] = el}
                  style={{ 
                    display: 'flex', 
                    flexDirection: 'column',
                    gap: '12px', 
                    padding: '16px', 
                    backgroundColor: '#ffffff', 
                    borderRadius: '10px', 
                    border: isSegmentActive ? '2px solid #3182ce' : '1px solid #e2e8f0',
                    boxShadow: isSegmentActive ? '0 4px 12px rgba(49, 130, 206, 0.08)' : '0 1px 3px rgba(0,0,0,0.01)',
                    transition: 'all 0.15s ease',
                    flexShrink: 0
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <select 
                      value={seg.speaker} 
                      onChange={(e) => handleSpeakerChange(seg.id, e.target.value)}
                      style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e0', fontSize: '13px', fontWeight: 'bold', color: '#4a5568' }}
                    >
                      <option value="Konuşmacı 1">👤 Konuşmacı 1</option>
                      <option value="Konuşmacı 2">👥 Konuşmacı 2</option>
                      <option value="Konuşmacı 3">🗣️ Konuşmacı 3</option>
                    </select>
                    <span style={{ fontFamily: 'monospace', fontSize: '13px', color: '#a0aec0' }}>
                      [{seg.start.toFixed(2)}s - {seg.end.toFixed(2)}s]
                    </span>
                    <button onClick={() => splitChunk(seg)} style={{ marginLeft: 'auto', padding: '4px 10px', backgroundColor: '#fed7d7', color: '#c53030', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>
                      ✂️ İmleçten Böl
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {seg.words.map((w, wIdx) => {
                      const isWordActive = currentTime >= w.start && currentTime <= w.end;
                      const isSelected = selectedWords.some(sw => sw.segId === seg.id && sw.wordIdx === wIdx);

                      return (
                        <div 
                          key={wIdx}
                          onClick={() => handleWordClick(seg, wIdx)}
                          style={{
                            backgroundColor: isWordActive ? '#ecc94b' : isSelected ? '#bee3f8' : '#f7fafc',
                            color: isWordActive ? '#000000' : '#2d3748',
                            border: isSelected ? '1px solid #3182ce' : '1px solid #e2e8f0',
                            borderRadius: '6px',
                            padding: '8px 14px',
                            fontWeight: isWordActive || isSelected ? '600' : '500',
                            fontSize: '15px',
                            cursor: 'pointer',
                            userSelect: 'none',
                            transition: 'all 0.1s'
                          }}
                        >
                          {w.word}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SAĞ PANEL: Zaman Aralıkları ve Metin Yönetim Merkezi */}
        <div style={{ width: '25%', height: '100%', backgroundColor: '#ffffff', padding: '25px', overflowY: 'auto', boxSizing: 'border-box', boxShadow: '-2px 0 10px rgba(0,0,0,0.02)' }}>
          <h3 style={{ marginTop: 0, color: '#2d3748', borderBottom: '2px solid #edf2f7', paddingBottom: '12px', fontSize: '16px' }}>
            📋 İşaretleme ve Düzenleme
          </h3>
          
          {selectedWords.length === 0 ? (
            <div style={{ color: '#a0aec0', fontSize: '14px', textAlign: 'center', marginTop: '40px', lineHeight: '1.5' }}>
              Manuel düzenleme yapmak, kelime eklemek/silmek veya saniye aralıklarını ayarlamak için sol panelden bir sözcüğe tıklayın.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {selectedWords.map((item, index) => (
                <div key={index} style={{ padding: '16px', backgroundColor: '#f7fafc', borderRadius: '8px', border: '1px solid #e2e8f0', borderLeft: '4px solid #3182ce' }}>
                  
                  <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
                    <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#2b6cb0' }}>"{item.word}"</span>
                    
                    <button 
                      onClick={() => deleteWord(item.segId, item.wordIdx)}
                      style={{ marginLeft: 'auto', padding: '4px 8px', backgroundColor: '#fff5f5', color: '#e53e3e', border: '1px solid #fed7d7', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}
                    >
                      🗑️ Sözcüğü Sil
                    </button>
                  </div>

                  {/* ⏱️ MANUEL ZAMAN ARALIĞI EDİTLEME ALANI (Yeni Eklenen Kısım) */}
                  <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', backgroundColor: '#edf2f7', padding: '10px', borderRadius: '6px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: '#4a5568', marginBottom: '2px' }}>Başlangıç (sn):</label>
                      <input 
                        type="number" 
                        step="0.01"
                        value={item.start} 
                        onChange={(e) => handleWordTimeChange(item.segId, item.wordIdx, 'start', e.target.value)}
                        style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #cbd5e0', fontSize: '12px', fontFamily: 'monospace' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: '600', color: '#4a5568', marginBottom: '2px' }}>Bitiş (sn):</label>
                      <input 
                        type="number" 
                        step="0.01"
                        value={item.end} 
                        onChange={(e) => handleWordTimeChange(item.segId, item.wordIdx, 'end', e.target.value)}
                        style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #cbd5e0', fontSize: '12px', fontFamily: 'monospace' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#4a5568', marginBottom: '6px' }}>Sözcük Metni (Düzenle):</label>
                      <input 
                        type="text" 
                        value={item.word} 
                        onChange={(e) => handleWordTextChange(item.segId, item.wordIdx, e.target.value)}
                        style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e0', fontSize: '14px', boxSizing: 'border-box', fontWeight: 'bold', backgroundColor: '#ffffff', color: '#2d3748' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#4a5568', marginBottom: '6px' }}>Tags / Etiketler:</label>
                      <input 
                        type="text" 
                        placeholder="Örn: NOUN, Focus, Aor+3sg..."
                        value={item.tags || ''} 
                        onChange={(e) => updateWordTagInPanel(item.segId, item.wordIdx, value)}
                        style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #cbd5e0', fontSize: '13px', boxSizing: 'border-box', outline: 'none', backgroundColor: '#ffffff' }}
                      />
                    </div>

                    <button
                      onClick={() => insertWordAfter(item.segId, item.wordIdx)}
                      style={{ marginTop: '5px', width: '100%', padding: '8px', backgroundColor: '#ebf8ff', color: '#2b6cb0', border: '1px solid #bee3f8', borderRadius: '4px', cursor: 'pointer', fontSize: '12px', fontWeight: '600' }}
                    >
                      ➕ Bu Kelimeden Sonra Yeni Kelime Ekle
                    </button>
                  </div>

                </div>
              ))}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default AudioWaveformEditor;