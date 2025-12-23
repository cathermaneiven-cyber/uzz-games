
import React, { useState, useEffect, useRef } from 'react';
import { 
  Palette, 
  Eraser, 
  Trash2, 
  Download, 
  Layers, 
  Plus, 
  Eye, 
  EyeOff, 
  Sparkles, 
  Save, 
  FolderOpen,
  ChevronRight,
  ChevronLeft,
  BrainCircuit,
  X,
  Sticker as StickerIcon,
  Image as ImageIcon,
  Loader2,
  Trash,
  Globe,
  Search,
  ExternalLink,
  Pipette,
  Wind
} from 'lucide-react';
import { Tool, Layer, DrawingSettings, SavedArtwork, AICritique, Sticker, SearchReference, PaletteResult } from './types';
import { analyzeArt, getCreativePrompt, generateSticker, searchArtReferences, generatePalette } from './services/geminiService';

const STORAGE_KEY = 'artemis_saved_art';
const STICKER_KEY = 'artemis_saved_stickers';

const App: React.FC = () => {
  // --- State ---
  const [layers, setLayers] = useState<Layer[]>([
    { id: '1', name: 'Background', visible: true, opacity: 1 },
    { id: '2', name: 'Sketch', visible: true, opacity: 1 }
  ]);
  const [activeLayerId, setActiveLayerId] = useState<string>('2');
  const [settings, setSettings] = useState<DrawingSettings>({
    color: '#3b82f6',
    size: 5,
    tool: Tool.BRUSH
  });
  const [savedGallery, setSavedGallery] = useState<SavedArtwork[]>([]);
  const [savedStickers, setSavedStickers] = useState<Sticker[]>([]);
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isAIPanelOpen, setIsAIPanelOpen] = useState(false);
  const [aiCritique, setAiCritique] = useState<AICritique | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPrompt, setAiPrompt] = useState<string>('');
  
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<'artworks' | 'stickers' | 'web'>('artworks');
  
  // Labs
  const [isStickerLabOpen, setIsStickerLabOpen] = useState(false);
  const [stickerPrompt, setStickerPrompt] = useState('');
  const [generatingSticker, setGeneratingSticker] = useState(false);
  const [currentStickerUrl, setCurrentStickerUrl] = useState<string | null>(null);

  const [isPaletteLabOpen, setIsPaletteLabOpen] = useState(false);
  const [paletteMood, setPaletteMood] = useState('');
  const [generatingPalette, setGeneratingPalette] = useState(false);
  const [currentPalette, setCurrentPalette] = useState<PaletteResult | null>(null);

  // Web Gallery
  const [webSearchQuery, setWebSearchQuery] = useState('');
  const [webSearching, setWebSearching] = useState(false);
  const [webResult, setWebResult] = useState<{ text: string, links: SearchReference[] } | null>(null);

  // --- Refs ---
  const canvasRefs = useRef<{ [key: string]: HTMLCanvasElement | null }>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const isDrawing = useRef(false);
  const lastPos = useRef({ x: 0, y: 0 });

  // --- Effects ---
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) setSavedGallery(JSON.parse(saved));
    
    const stick = localStorage.getItem(STICKER_KEY);
    if (stick) setSavedStickers(JSON.parse(stick));
    
    fetchNewPrompt();
  }, []);

  // --- Helpers ---
  const fetchNewPrompt = async () => {
    const p = await getCreativePrompt();
    setAiPrompt(p);
  };

  const getActiveContext = () => {
    const canvas = canvasRefs.current[activeLayerId] as any;
    return canvas?.getContext('2d');
  };

  const addLayer = () => {
    const newId = Math.random().toString(36).substr(2, 9);
    const newLayer: Layer = {
      id: newId,
      name: `Layer ${layers.length + 1}`,
      visible: true,
      opacity: 1
    };
    setLayers([...layers, newLayer]);
    setActiveLayerId(newId);
  };

  const toggleLayerVisibility = (id: string) => {
    setLayers(layers.map(l => l.id === id ? { ...l, visible: !l.visible } : l));
  };

  const deleteLayer = (id: string) => {
    if (layers.length <= 1) return;
    setLayers(layers.filter(l => l.id !== id));
    if (activeLayerId === id) setActiveLayerId(layers[0].id);
  };

  // --- Drawing Logic (Fixed Precision) ---
  const getCoordinates = (e: React.MouseEvent | React.TouchEvent): { x: number, y: number } => {
    // Cast to any because the environment may lack proper HTMLCanvasElement type definitions
    const canvas = canvasRefs.current[activeLayerId] as any;
    if (!canvas) return { x: 0, y: 0 };
    
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? (e as any).touches[0].clientX : (e as any).clientX;
    const clientY = 'touches' in e ? (e as any).touches[0].clientY : (e as any).clientY;
    
    // Scale factor: internal resolution / displayed width
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    isDrawing.current = true;
    const pos = getCoordinates(e);
    lastPos.current = pos;
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawing.current) return;
    const ctx = getActiveContext();
    if (!ctx) return;

    const pos = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = settings.size;
    
    if (settings.tool === Tool.ERASER) {
      ctx.globalCompositeOperation = 'destination-out';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = settings.color;
    }

    ctx.stroke();
    lastPos.current = pos;
  };

  const stopDrawing = () => {
    isDrawing.current = false;
  };

  const clearCurrentLayer = () => {
    const ctx = getActiveContext();
    const canvas = canvasRefs.current[activeLayerId] as any;
    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // --- Palette Lab ---
  const handleGeneratePalette = async () => {
    if (!paletteMood.trim()) return;
    setGeneratingPalette(true);
    const res = await generatePalette(paletteMood);
    setCurrentPalette(res);
    setGeneratingPalette(false);
  };

  // --- Web Gallery Search ---
  const handleWebSearch = async () => {
    if (!webSearchQuery.trim()) return;
    setWebSearching(true);
    const res = await searchArtReferences(webSearchQuery);
    setWebResult(res);
    setWebSearching(false);
  };

  // --- Export / Saving ---
  const exportImage = () => {
    const compositeCanvas = (window as any).document.createElement('canvas');
    const firstLayer = canvasRefs.current[layers[0].id] as any;
    if (!firstLayer) return;
    compositeCanvas.width = firstLayer.width;
    compositeCanvas.height = firstLayer.height;
    const cctx = compositeCanvas.getContext('2d');
    if (!cctx) return;

    layers.forEach(layer => {
      if (layer.visible) {
        const lCanvas = canvasRefs.current[layer.id] as any;
        if (lCanvas) {
          cctx.globalAlpha = layer.opacity;
          cctx.drawImage(lCanvas, 0, 0);
        }
      }
    });

    const link = (window as any).document.createElement('a');
    link.download = 'artemis-masterpiece.png';
    link.href = (compositeCanvas as any).toDataURL();
    link.click();
  };

  const saveToGallery = () => {
    const compositeCanvas = (window as any).document.createElement('canvas');
    const firstLayer = canvasRefs.current[layers[0].id] as any;
    if (!firstLayer) return;
    compositeCanvas.width = firstLayer.width;
    compositeCanvas.height = firstLayer.height;
    const cctx = compositeCanvas.getContext('2d');
    if (!cctx) return;

    const layersWithData = layers.map(layer => {
      const lCanvas = canvasRefs.current[layer.id] as any;
      return {
        ...layer,
        dataUrl: lCanvas ? lCanvas.toDataURL() : undefined
      };
    });

    layers.forEach(l => {
        const lCanvas = canvasRefs.current[l.id] as any;
        if (lCanvas && l.visible) cctx.drawImage(lCanvas, 0, 0);
    });

    const newArt: SavedArtwork = {
      id: Date.now().toString(),
      name: `Untitled ${savedGallery.length + 1}`,
      timestamp: Date.now(),
      thumbnail: (compositeCanvas as any).toDataURL('image/png', 0.5),
      layers: layersWithData
    };

    const updated = [newArt, ...savedGallery];
    setSavedGallery(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    (window as any).alert("Artwork saved to local gallery!");
  };

  const loadFromGallery = (art: SavedArtwork) => {
    setLayers(art.layers.map(({ dataUrl, ...rest }: any) => rest));
    setActiveLayerId(art.layers[0].id);
    
    setTimeout(() => {
      art.layers.forEach(l => {
        if (l.dataUrl) {
          const canvas = canvasRefs.current[l.id] as any;
          const ctx = canvas?.getContext('2d');
          if (ctx && canvas) {
            const img = new (window as any).Image();
            img.onload = () => {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0);
            };
            img.src = l.dataUrl;
          }
        }
      });
    }, 100);
    setIsLibraryOpen(false);
  };

  const handleGenerateSticker = async () => {
    if (!stickerPrompt.trim()) return;
    setGeneratingSticker(true);
    const url = await generateSticker(stickerPrompt);
    setCurrentStickerUrl(url);
    setGeneratingSticker(false);
  };

  const handleSaveSticker = () => {
    if (!currentStickerUrl) return;
    const newSticker: Sticker = {
      id: Date.now().toString(),
      prompt: stickerPrompt,
      url: currentStickerUrl,
      timestamp: Date.now()
    };
    const updated = [newSticker, ...savedStickers];
    setSavedStickers(updated);
    localStorage.setItem(STICKER_KEY, JSON.stringify(updated));
    setCurrentStickerUrl(null);
    setStickerPrompt('');
    (window as any).alert("Sticker added to collection!");
  };

  const handleAICritique = async () => {
    setAiLoading(true);
    setIsAIPanelOpen(true);
    
    const compositeCanvas = (window as any).document.createElement('canvas');
    const firstLayer = canvasRefs.current[layers[0].id] as any;
    if (!firstLayer) return;
    compositeCanvas.width = firstLayer.width;
    compositeCanvas.height = firstLayer.height;
    const cctx = compositeCanvas.getContext('2d');
    if (!cctx) return;

    layers.forEach(l => {
        const lCanvas = canvasRefs.current[l.id] as any;
        if (lCanvas && l.visible) cctx.drawImage(lCanvas, 0, 0);
    });

    const imageData = (compositeCanvas as any).toDataURL('image/png');
    const critique = await analyzeArt(imageData);
    setAiCritique(critique);
    setAiLoading(false);
  };

  return (
    <div className="flex h-screen w-screen bg-slate-950 text-slate-200 select-none overflow-hidden">
      {/* --- Sidebar (Tools) --- */}
      <aside className={`fixed inset-y-0 left-0 z-40 bg-slate-900 border-r border-slate-800 transition-all duration-300 flex flex-col ${isSidebarOpen ? 'w-64' : 'w-16'}`}>
        <div className="p-4 flex items-center justify-between border-b border-slate-800">
          {isSidebarOpen && <h1 className="text-xl font-black text-blue-400 flex items-center gap-2"><Wind size={24} className="animate-spin-slow" /> ARTEMIS</h1>}
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-1 hover:bg-slate-800 rounded">
            {isSidebarOpen ? <ChevronLeft /> : <ChevronRight />}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-6">
          {/* Tools */}
          <div className="space-y-2">
            <p className={`text-[10px] font-bold text-slate-600 uppercase tracking-widest ${!isSidebarOpen && 'hidden'}`}>Tools</p>
            <div className="grid grid-cols-1 gap-1">
              <button 
                onClick={() => setSettings({ ...settings, tool: Tool.BRUSH })}
                className={`flex items-center gap-3 p-3 rounded-xl transition-all ${settings.tool === Tool.BRUSH ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'hover:bg-slate-800 text-slate-400'}`}
              >
                <Palette size={20} />
                {isSidebarOpen && <span className="text-sm font-semibold">Brush</span>}
              </button>
              <button 
                onClick={() => setSettings({ ...settings, tool: Tool.ERASER })}
                className={`flex items-center gap-3 p-3 rounded-xl transition-all ${settings.tool === Tool.ERASER ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'hover:bg-slate-800 text-slate-400'}`}
              >
                <Eraser size={20} />
                {isSidebarOpen && <span className="text-sm font-semibold">Eraser</span>}
              </button>
            </div>
          </div>

          {/* Labs */}
          <div className="space-y-2">
            <p className={`text-[10px] font-bold text-slate-600 uppercase tracking-widest ${!isSidebarOpen && 'hidden'}`}>Labs</p>
            <div className="grid grid-cols-1 gap-1">
              <button 
                onClick={() => setIsStickerLabOpen(true)}
                className={`flex items-center gap-3 p-3 rounded-xl bg-pink-600/10 text-pink-400 hover:bg-pink-600/20 transition-all border border-pink-500/20 ${!isSidebarOpen && 'justify-center'}`}
              >
                <StickerIcon size={20} />
                {isSidebarOpen && <span className="text-sm font-semibold">Stickers</span>}
              </button>
              <button 
                onClick={() => setIsPaletteLabOpen(true)}
                className={`flex items-center gap-3 p-3 rounded-xl bg-amber-600/10 text-amber-400 hover:bg-amber-600/20 transition-all border border-amber-500/20 ${!isSidebarOpen && 'justify-center'}`}
              >
                <Pipette size={20} />
                {isSidebarOpen && <span className="text-sm font-semibold">Palettes</span>}
              </button>
            </div>
          </div>

          {/* Settings */}
          {isSidebarOpen && (
            <div className="space-y-4">
               <p className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">Settings</p>
               <div className="space-y-4 px-1">
                  <div className="flex flex-col gap-2">
                      <label className="text-xs text-slate-500 font-bold uppercase">Main Color</label>
                      <input 
                          type="color" 
                          value={settings.color} 
                          onChange={(e) => setSettings({ ...settings, color: (e.target as any).value })}
                          className="w-full h-12 rounded-xl cursor-pointer bg-slate-800 border-none outline-none ring-1 ring-slate-700"
                      />
                  </div>
                  <div className="flex flex-col gap-2">
                      <div className="flex justify-between text-xs text-slate-500 font-bold uppercase">
                          <label>Stroke Size</label>
                          <span>{settings.size}px</span>
                      </div>
                      <input 
                          type="range" min="1" max="150" 
                          value={settings.size}
                          onChange={(e) => setSettings({ ...settings, size: parseInt((e.target as any).value) })}
                          className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                      />
                  </div>
               </div>
            </div>
          )}

          {/* AI Feature */}
          <div className="space-y-2">
            <p className={`text-[10px] font-bold text-slate-600 uppercase tracking-widest ${!isSidebarOpen && 'hidden'}`}>Assistant</p>
            <button 
              onClick={handleAICritique}
              className={`w-full flex items-center gap-3 p-3 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white hover:brightness-110 transition-all shadow-lg ${!isSidebarOpen && 'justify-center'}`}
            >
              <BrainCircuit size={20} />
              {isSidebarOpen && <span className="text-sm font-semibold">Get Critique</span>}
            </button>
          </div>
        </div>

        {/* Global Actions */}
        <div className="p-3 border-t border-slate-800 space-y-1">
          <button 
            onClick={() => { setLibraryTab('artworks'); setIsLibraryOpen(true); }}
            className={`w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-800 text-slate-400 transition-colors ${!isSidebarOpen && 'justify-center'}`}
          >
            <FolderOpen size={20} />
            {isSidebarOpen && <span className="text-sm font-semibold text-slate-300">Library</span>}
          </button>
          <button 
            onClick={() => { setLibraryTab('web'); setIsLibraryOpen(true); }}
            className={`w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-800 text-slate-400 transition-colors ${!isSidebarOpen && 'justify-center'}`}
          >
            <Globe size={20} />
            {isSidebarOpen && <span className="text-sm font-semibold text-slate-300">Web Inspo</span>}
          </button>
          <button 
            onClick={saveToGallery}
            className={`w-full flex items-center gap-3 p-3 rounded-xl hover:bg-slate-800 text-slate-400 transition-colors ${!isSidebarOpen && 'justify-center'}`}
          >
            <Save size={20} />
            {isSidebarOpen && <span className="text-sm font-semibold text-slate-300">Save Work</span>}
          </button>
        </div>
      </aside>

      {/* --- Main Workspace --- */}
      <main className={`flex-1 relative transition-all duration-300 ${isSidebarOpen ? 'ml-64' : 'ml-16'} ${isAIPanelOpen ? 'mr-80' : 'mr-0'}`}>
        <div 
          ref={containerRef}
          className="absolute inset-0 bg-slate-950 flex items-center justify-center overflow-hidden cursor-crosshair"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        >
          {layers.map((layer) => (
            <canvas
              key={layer.id}
              ref={el => { canvasRefs.current[layer.id] = el; }}
              width={1920}
              height={1080}
              className={`absolute top-0 left-0 w-full h-full object-contain pointer-events-none transition-opacity duration-200 ${layer.id === activeLayerId ? 'pointer-events-auto' : ''}`}
              style={{ 
                opacity: layer.visible ? layer.opacity : 0,
                zIndex: layers.findIndex(l => l.id === layer.id)
              }}
            />
          ))}
          
          <div className="absolute inset-0 pointer-events-none opacity-5 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]"></div>
        </div>

        {/* Floating Top UI */}
        <div className="absolute top-8 left-1/2 -translate-x-1/2 flex items-center gap-4 z-10">
          <div className="px-6 py-3 bg-slate-900/90 backdrop-blur-2xl rounded-2xl border border-white/5 text-sm text-slate-300 flex items-center gap-3 shadow-2xl ring-1 ring-white/10">
              <Sparkles size={16} className="text-amber-400 shrink-0 animate-pulse" />
              <span className="italic font-medium">{aiPrompt}</span>
              <button onClick={fetchNewPrompt} className="p-1 hover:text-white transition-colors bg-white/5 rounded-lg ml-2"><ChevronRight size={16}/></button>
          </div>
          <button onClick={exportImage} className="p-3 bg-blue-600 hover:bg-blue-500 rounded-2xl text-white shadow-xl shadow-blue-900/30 transition-all hover:scale-105">
            <Download size={20} />
          </button>
        </div>

        {/* --- Layers Panel (Refined) --- */}
        <div className="absolute bottom-8 right-8 w-64 bg-slate-900/95 backdrop-blur-2xl border border-white/5 rounded-[24px] shadow-2xl overflow-hidden flex flex-col max-h-[400px] z-10">
          <div className="p-4 bg-white/5 flex items-center justify-between border-b border-white/5">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">Layer Stack</h3>
            <button onClick={addLayer} className="p-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 rounded-lg transition-colors"><Plus size={18}/></button>
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            {[...layers].reverse().map((layer) => (
              <div 
                key={layer.id}
                onClick={() => setActiveLayerId(layer.id)}
                className={`group flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-all ${activeLayerId === layer.id ? 'bg-blue-600 text-white shadow-lg ring-1 ring-white/20' : 'hover:bg-white/5 text-slate-400'}`}
              >
                <button 
                    onClick={(e) => { e.stopPropagation(); toggleLayerVisibility(layer.id); }}
                    className="p-1.5 hover:bg-black/20 rounded-lg transition-colors"
                >
                  {layer.visible ? <Eye size={16}/> : <EyeOff size={16}/>}
                </button>
                <span className="flex-1 text-xs font-bold truncate">{layer.name}</span>
                <button 
                  onClick={(e) => { e.stopPropagation(); deleteLayer(layer.id); }}
                  className="p-1.5 opacity-0 group-hover:opacity-100 hover:bg-red-500 rounded-lg text-white transition-all"
                >
                  <Trash2 size={14}/>
                </button>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* --- AI Feedback Panel --- */}
      {isAIPanelOpen && (
        <aside className="fixed inset-y-0 right-0 w-80 bg-slate-900 border-l border-white/5 z-50 flex flex-col shadow-2xl animate-in slide-in-from-right duration-500">
          <div className="p-6 border-b border-white/5 flex items-center justify-between bg-gradient-to-r from-blue-900/20 to-transparent">
            <div className="flex items-center gap-3 text-blue-400 font-black tracking-tighter text-xl">
              <BrainCircuit size={22} />
              <span>AI MUSE</span>
            </div>
            <button onClick={() => setIsAIPanelOpen(false)} className="p-2 hover:bg-white/5 rounded-full transition-colors"><X /></button>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-8">
            {aiLoading ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
                <Loader2 size={40} className="text-blue-500 animate-spin" />
                <p className="text-sm font-black tracking-widest uppercase">Analyzing Canvas...</p>
              </div>
            ) : aiCritique ? (
              <>
                <div className="space-y-3">
                  <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">The Insight</h4>
                  <p className="text-sm leading-relaxed text-slate-300 bg-white/5 p-4 rounded-3xl border border-white/5">{aiCritique.analysis}</p>
                </div>

                <div className="space-y-4">
                  <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">Next Steps</h4>
                  <ul className="space-y-3">
                    {aiCritique.suggestions.map((s, i) => (
                      <li key={i} className="flex gap-4 text-sm text-slate-300 bg-white/5 p-4 rounded-3xl border border-white/5 group">
                        <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center text-[10px] font-black text-white shrink-0">
                          {i + 1}
                        </div>
                        <span className="leading-relaxed">{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            ) : null}
          </div>

          <div className="p-6 border-t border-white/5">
             <button onClick={handleAICritique} className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-[20px] transition-all shadow-xl shadow-blue-900/30">
               REFRESH INSIGHTS
             </button>
          </div>
        </aside>
      )}

      {/* --- Portfolio & Web Library --- */}
      {isLibraryOpen && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-3xl flex items-center justify-center p-6 animate-in fade-in duration-300">
          <div className="bg-slate-900 border border-white/10 rounded-[48px] w-full max-w-7xl h-[85vh] flex flex-col shadow-2xl overflow-hidden ring-1 ring-white/5">
            <div className="p-10 flex flex-col lg:flex-row items-center justify-between gap-10 border-b border-white/5">
              <div className="flex items-center gap-6">
                <div className="p-5 bg-blue-600/10 rounded-[32px] text-blue-400 ring-1 ring-blue-500/20">
                  <FolderOpen size={40} />
                </div>
                <div>
                  <h2 className="text-5xl font-black tracking-tightest">THE VAULT</h2>
                  <p className="text-slate-500 font-bold uppercase tracking-widest text-xs mt-2">Personal & Collective Inspiration</p>
                </div>
              </div>
              
              <div className="flex bg-slate-800/50 p-2 rounded-[32px] ring-1 ring-white/10">
                <button 
                  onClick={() => setLibraryTab('artworks')}
                  className={`flex items-center gap-3 px-8 py-4 rounded-[24px] text-sm font-black tracking-widest uppercase transition-all ${libraryTab === 'artworks' ? 'bg-blue-600 text-white shadow-2xl' : 'text-slate-500 hover:text-white'}`}
                >
                  <ImageIcon size={18} /> ART
                </button>
                <button 
                  onClick={() => setLibraryTab('stickers')}
                  className={`flex items-center gap-3 px-8 py-4 rounded-[24px] text-sm font-black tracking-widest uppercase transition-all ${libraryTab === 'stickers' ? 'bg-pink-600 text-white shadow-2xl' : 'text-slate-500 hover:text-white'}`}
                >
                  <StickerIcon size={18} /> LABS
                </button>
                <button 
                  onClick={() => setLibraryTab('web')}
                  className={`flex items-center gap-3 px-8 py-4 rounded-[24px] text-sm font-black tracking-widest uppercase transition-all ${libraryTab === 'web' ? 'bg-indigo-600 text-white shadow-2xl' : 'text-slate-500 hover:text-white'}`}
                >
                  <Globe size={18} /> WEB
                </button>
              </div>

              <button onClick={() => setIsLibraryOpen(false)} className="p-4 hover:bg-white/5 rounded-full transition-colors"><X size={32} /></button>
            </div>
            
            <div className="flex-1 overflow-y-auto custom-scrollbar p-10">
              {libraryTab === 'artworks' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-10">
                  {savedGallery.map((art) => (
                    <div key={art.id} className="group bg-white/5 rounded-[40px] overflow-hidden border border-white/5 transition-all flex flex-col hover:-translate-y-2 hover:border-blue-500/30">
                      <div className="aspect-[4/3] relative overflow-hidden cursor-pointer" onClick={() => loadFromGallery(art)}>
                        <img src={art.thumbnail} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 flex items-end p-8 opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="bg-blue-600 text-white px-6 py-2 rounded-2xl text-xs font-black uppercase">Resume Sketch</span>
                        </div>
                      </div>
                      <div className="p-6 flex items-center justify-between">
                        <div>
                          <p className="font-black text-lg">{art.name}</p>
                          <p className="text-[10px] text-slate-600 font-bold uppercase mt-1">{new Date(art.timestamp).toLocaleDateString()}</p>
                        </div>
                        <button 
                          onClick={() => {
                            if((window as any).confirm("Delete forever?")) {
                                const up = savedGallery.filter(a => a.id !== art.id);
                                setSavedGallery(up);
                                localStorage.setItem(STORAGE_KEY, JSON.stringify(up));
                            }
                          }}
                          className="p-3 text-slate-600 hover:text-red-400 hover:bg-red-400/10 rounded-2xl"
                        >
                          <Trash size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : libraryTab === 'web' ? (
                <div className="flex flex-col gap-10 h-full">
                  <div className="flex gap-4">
                    <div className="relative flex-1">
                      <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-500" />
                      <input 
                        placeholder="Search for reference artists, color studies, or techniques..."
                        value={webSearchQuery}
                        onChange={(e) => setWebSearchQuery((e.target as any).value)}
                        className="w-full bg-white/5 border border-white/10 rounded-[32px] py-6 px-16 text-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                        onKeyDown={(e) => e.key === 'Enter' && handleWebSearch()}
                      />
                    </div>
                    <button 
                      onClick={handleWebSearch}
                      disabled={webSearching || !webSearchQuery.trim()}
                      className="px-10 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-black rounded-[32px] transition-all flex items-center gap-3"
                    >
                      {webSearching ? <Loader2 className="animate-spin" /> : <Globe />}
                      SEARCH WEB
                    </button>
                  </div>

                  {webSearching ? (
                    <div className="flex-1 flex flex-col items-center justify-center opacity-50 space-y-6">
                      <Loader2 size={64} className="animate-spin text-indigo-500" />
                      <p className="text-xl font-black uppercase tracking-widest">Scanning Global Archives...</p>
                    </div>
                  ) : webResult ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                      <div className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-400">Analysis</h3>
                        <div className="bg-white/5 p-8 rounded-[40px] border border-white/5 leading-relaxed text-slate-300 whitespace-pre-wrap">
                          {webResult.text}
                        </div>
                      </div>
                      <div className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-400">Sources & Inspo</h3>
                        <div className="grid gap-4">
                          {webResult.links.map((link, i) => (
                            <a 
                              key={i} 
                              href={link.uri} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="group flex items-center justify-between p-6 bg-white/5 hover:bg-indigo-600/10 rounded-[32px] border border-white/5 hover:border-indigo-500/30 transition-all"
                            >
                              <div className="flex flex-col gap-1">
                                <span className="font-black text-slate-200 group-hover:text-indigo-300 transition-colors">{link.title}</span>
                                <span className="text-[10px] text-slate-500 truncate w-64 italic">{link.uri}</span>
                              </div>
                              <ExternalLink size={20} className="text-slate-600 group-hover:text-indigo-400" />
                            </a>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center opacity-20 text-center">
                      <Globe size={120} className="mb-8" />
                      <p className="text-3xl font-black uppercase tracking-widest">Connect to Global Inspo</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-8">
                    {savedStickers.map((s) => (
                      <div key={s.id} className="group bg-white/5 p-4 rounded-[40px] border border-white/5 flex flex-col gap-4">
                        <div className="aspect-square bg-slate-950 rounded-[32px] overflow-hidden relative">
                          <img src={s.url} className="w-full h-full object-contain p-4 group-hover:scale-110 transition-transform duration-500" />
                        </div>
                        <p className="text-[10px] font-bold text-slate-500 text-center italic truncate">"{s.prompt}"</p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- Palette Lab Modal --- */}
      {isPaletteLabOpen && (
        <div className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-3xl flex items-center justify-center p-6 animate-in zoom-in duration-300">
           <div className="bg-slate-900 border border-amber-500/20 rounded-[56px] w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden ring-1 ring-white/5">
              <div className="p-10 pb-4 flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <div className="p-4 bg-amber-600/10 rounded-3xl text-amber-500 ring-1 ring-amber-500/30">
                    <Pipette size={32} />
                  </div>
                  <h2 className="text-4xl font-black tracking-tightest">PALETTE ARCHITECT</h2>
                </div>
                <button onClick={() => setIsPaletteLabOpen(false)} className="p-3 hover:bg-white/5 rounded-full text-slate-500 transition-colors">
                  <X size={32} />
                </button>
              </div>

              <div className="p-10 space-y-10">
                 <div className="flex gap-4">
                    <input 
                      placeholder="Define the mood... (e.g. 'Deep Sea Biome' or 'Tokyo Night')"
                      value={paletteMood}
                      // Use 'any' casting for event targets in environments with restricted DOM types
                      onChange={(e) => setPaletteMood((e.target as any).value)}
                      className="flex-1 bg-white/5 border border-white/10 rounded-[32px] p-6 text-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                      onKeyDown={(e) => e.key === 'Enter' && handleGeneratePalette()}
                    />
                    <button 
                      onClick={handleGeneratePalette}
                      disabled={generatingPalette || !paletteMood.trim()}
                      className="px-8 bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-black rounded-[32px] transition-all"
                    >
                      {generatingPalette ? <Loader2 className="animate-spin" /> : <Sparkles />}
                    </button>
                 </div>

                 {currentPalette && (
                   <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
                      <div className="flex h-48 rounded-[40px] overflow-hidden shadow-2xl ring-1 ring-white/10">
                        {currentPalette.colors.map((color, i) => (
                          <div 
                            key={i} 
                            style={{ backgroundColor: color }} 
                            className="flex-1 group relative cursor-pointer"
                            onClick={() => setSettings({ ...settings, color: color })}
                          >
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="text-[10px] font-black text-white uppercase tracking-widest">Apply</span>
                            </div>
                            <div className="absolute bottom-4 left-0 right-0 text-center">
                              <span className="text-[10px] font-black text-white/50 group-hover:text-white transition-colors">{color}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="text-center">
                         <p className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-500 mb-2">Theme Identity</p>
                         <p className="text-2xl font-black text-amber-500 capitalize italic tracking-tight">"{currentPalette.theme}"</p>
                      </div>
                   </div>
                 )}
              </div>
           </div>
        </div>
      )}

      {/* --- Sticker Lab Modal --- */}
      {isStickerLabOpen && (
        <div className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-3xl flex items-center justify-center p-6 animate-in zoom-in duration-300">
           <div className="bg-slate-900 border border-pink-500/20 rounded-[56px] w-full max-w-2xl flex flex-col shadow-2xl overflow-hidden ring-1 ring-white/5">
              <div className="p-10 pb-4 flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <div className="p-4 bg-pink-600/10 rounded-3xl text-pink-500 ring-1 ring-pink-500/30">
                    <StickerIcon size={32} />
                  </div>
                  <h2 className="text-4xl font-black tracking-tightest">STICKER FORGE</h2>
                </div>
                <button onClick={() => { setIsStickerLabOpen(false); setCurrentStickerUrl(null); }} className="p-3 hover:bg-white/5 rounded-full text-slate-500 transition-colors">
                  <X size={32} />
                </button>
              </div>

              <div className="p-10 pt-4 space-y-10">
                 <div className="space-y-4">
                    <textarea 
                      placeholder="Describe the asset... (e.g. 'A glowing holographic koi fish')"
                      value={stickerPrompt}
                      // Use 'any' casting for event targets in environments with restricted DOM types
                      onChange={(e) => setStickerPrompt((e.target as any).value)}
                      className="w-full bg-white/5 border border-white/10 rounded-[32px] p-8 text-xl focus:outline-none focus:ring-2 focus:ring-pink-500/50 min-h-[120px] resize-none"
                    />
                 </div>

                 <div className="aspect-square bg-slate-950 rounded-[48px] border border-white/5 relative overflow-hidden flex items-center justify-center group shadow-inner">
                    {generatingSticker ? (
                      <div className="flex flex-col items-center gap-6 animate-pulse">
                         <Loader2 size={64} className="text-pink-500 animate-spin" />
                         <p className="text-lg font-black uppercase tracking-widest text-pink-500/80">Forging Digital Matter...</p>
                      </div>
                    ) : currentStickerUrl ? (
                      <img src={currentStickerUrl} className="w-full h-full object-contain p-12 drop-shadow-[0_0_50px_rgba(236,72,153,0.3)] animate-in zoom-in duration-700" />
                    ) : (
                      <div className="text-center opacity-10">
                         <ImageIcon size={120} className="mx-auto" />
                      </div>
                    )}
                 </div>

                 <div className="flex gap-4">
                    {currentStickerUrl ? (
                      <>
                        <button 
                          onClick={() => setCurrentStickerUrl(null)}
                          className="flex-1 py-6 bg-slate-800 hover:bg-slate-700 text-white font-black rounded-[32px] uppercase tracking-widest transition-all"
                        >
                          Discard
                        </button>
                        <button 
                          onClick={handleSaveSticker}
                          className="flex-[2] py-6 bg-gradient-to-r from-pink-600 to-rose-600 text-white font-black rounded-[32px] uppercase tracking-widest transition-all shadow-2xl"
                        >
                          Add to Collection
                        </button>
                      </>
                    ) : (
                      <button 
                        disabled={generatingSticker || !stickerPrompt.trim()}
                        onClick={handleGenerateSticker}
                        className="w-full py-6 bg-gradient-to-r from-pink-600 to-rose-600 disabled:opacity-50 text-white font-black rounded-[32px] uppercase tracking-widest transition-all shadow-2xl flex items-center justify-center gap-4 text-xl"
                      >
                        {generatingSticker ? <Loader2 className="animate-spin" /> : <Sparkles />}
                        FORGE MAGIC
                      </button>
                    )}
                 </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default App;
