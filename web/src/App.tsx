import { useState, useEffect, useCallback } from 'react';
import * as ort from 'onnxruntime-web';
import { loadModel, type Detection } from './utils/yolo';
import VideoDetector from './components/VideoDetector';
import CameraDetector from './components/CameraDetector';
import Navbar from './components/Navbar';
import RealTimeStats from './components/RealTimeStats';
import HistoryStats, { type SessionRecord, type Snapshot } from './components/HistoryStats';
import clsx from 'clsx';
import { Video, Camera, Activity, AlertTriangle, PieChart } from 'lucide-react';

function App() {
  const [session, setSession] = useState<ort.InferenceSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<'video' | 'camera' | 'history'>('video');
  const [error, setError] = useState<string | null>(null);
  
  // Real-time stats
  const [currentDetections, setCurrentDetections] = useState<Detection[]>([]);
  const [currentSource, setCurrentSource] = useState<string | undefined>(undefined);
  const [currentSnapshots, setCurrentSnapshots] = useState<Snapshot[]>([]);
  
  // History
  const [history, setHistory] = useState<SessionRecord[]>([]);

  // Load history from local storage
  useEffect(() => {
    const saved = localStorage.getItem('guard_history');
    if (saved) {
        try {
            setHistory(JSON.parse(saved));
        } catch (e) {
            console.error("Failed to parse history", e);
        }
    }
  }, []);

  // Save history
  useEffect(() => {
      localStorage.setItem('guard_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    loadModel("/model.enc")
      .then(s => {
        setSession(s);
        setLoading(false);
      })
      .catch(e => {
        console.error(e);
        setError("Error cargando el modelo seguro (model.enc): " + e.message);
        setLoading(false);
      });
  }, []);

  const handleSnapshot = useCallback((image: string, detections: Detection[]) => {
      // Limit snapshots to 20 per session to avoid memory issues
      setCurrentSnapshots(prev => {
          if (prev.length >= 20) return prev;
          return [...prev, {
              id: Date.now(),
              timestamp: Date.now(),
              imageUrl: image,
              detections: detections.map(d => ({ label: d.label, conf: d.conf }))
          }];
      });
  }, []);



  // We need a way to start/stop recording stats for history.
  // For this MVP, let's create a "Session" when the page loads or mode changes?
  // Actually, the user wants "save everything user did".
  // Let's add a "End Analysis & Save" button or similar, or just save on mode change.

  // Simplified: We will just aggregate counts in real-time stats component? No, App state.
  const [sessionStats, setSessionStats] = useState({
      total: 0,
      longitudinal: 0,
      transversal: 0,
      cocodrilo: 0,
      bache: 0,
      startTime: Date.now()
  });

  const updateSessionStats = useCallback((detections: Detection[]) => {
      setCurrentDetections(detections);
      
      if (detections.length > 0) {
          setSessionStats(prev => {
              const next = { ...prev };
              next.total += detections.length; // This counts every frame! Maybe too much?
              // Usually we want unique objects? That requires tracking IDs (DeepSort).
              // Since we don't have tracking, we can only count "detections per frame".
              // Accumulating frame-detections is meaningless numbers (thousands).
              // Let's just track "max detections in a frame" or "frames with detections"?
              // Or just average?
              
              // Interpretation: "Estadisticas de lo que hizo". 
              // Let's count *events* of detection. 
              // To avoid explosion, we only add to specific counters.
              
              // Let's just do a simple aggregation: 
              // Count "Frames with X damage".
              
              detections.forEach(d => {
                  if (d.label === "Grieta Longitudinal") next.longitudinal++;
                  if (d.label === "Grieta Transversal") next.transversal++;
                  if (d.label === "Piel de Cocodrilo") next.cocodrilo++;
                  if (d.label === "Bache") next.bache++;
              });
              return next;
          });
      }
  }, []);

  // When leaving a mode OR loading a new video, save session
  const saveSession = useCallback(() => {
     if (sessionStats.total === 0) return; // Empty session

     const newRecord: SessionRecord = {
         id: Date.now(),
         date: new Date().toLocaleString(),
         type: mode === 'video' ? 'Video' : 'Camera',
         source: currentSource,
         durationSeconds: Math.round((Date.now() - sessionStats.startTime) / 1000),
         snapshots: currentSnapshots,
         detectionsCount: {
             total: sessionStats.longitudinal + sessionStats.transversal + sessionStats.cocodrilo + sessionStats.bache,
             longitudinal: sessionStats.longitudinal,
             transversal: sessionStats.transversal,
             cocodrilo: sessionStats.cocodrilo,
             bache: sessionStats.bache
         }
     };
     
     try {
         setHistory(prev => [newRecord, ...prev]);
     } catch (e) {
         console.error("Storage error", e);
     }
  }, [mode, sessionStats, currentSource, currentSnapshots]);

  const resetStats = () => {
      setSessionStats({
         total: 0, longitudinal: 0, transversal: 0, cocodrilo: 0, bache: 0, startTime: Date.now()
     });
     setCurrentSource(undefined); // Unless set by video load
     setCurrentSnapshots([]);
  };

  const changeMode = (newMode: 'video' | 'camera' | 'history') => {
      if (mode !== 'history') {
          saveSession();
      }
      setMode(newMode);
      resetStats();
      if (newMode === 'camera') setCurrentSource('Live Camera Feed');
  };

  const handleVideoLoad = (filename: string) => {
      // If we were already tracking a session, save it first
      if (sessionStats.total > 0) {
          saveSession();
      }
      // Start new session
      resetStats();
      setCurrentSource(filename);
      // Reset start time explicitly for the new video
      setSessionStats(prev => ({...prev, startTime: Date.now()}));
  };

  return (
    <div className="layout-container">
       <Navbar />

       <div className="main-content">
          <div className="hero-section">
             <h2 style={{fontSize: '2.5rem', fontWeight: 800, marginBottom: '1rem', background: 'linear-gradient(180deg, #fff, #a1a1aa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent'}}>
                Detección Inteligente de Infraestructura
             </h2>
             <p style={{color: 'var(--color-text-dim)', maxWidth: '600px', margin: '0 auto', fontSize: '1.1rem', lineHeight: 1.6}}>
                Sistema avanzado compatible con WebGPU.
             </p>
          </div>

          {loading ? (
             <div className="glass card" style={{textAlign: 'center', padding: '6rem 2rem'}}>
                 <div style={{display: 'inline-block', position: 'relative'}}>
                     <div style={{position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid var(--color-primary)', opacity: 0.3, animation: 'pulse-glow 2s infinite'}}></div>
                     <Activity size={64} className="spin-slow" color="var(--color-primary)" style={{animation: 'spin 3s linear infinite'}} />
                 </div>
                 <h2 style={{marginTop: '2rem', fontSize: '1.5rem'}}>Inicializando GUARD</h2>
                 <p style={{color: 'var(--color-text-dim)'}}>Desencriptando modelo...</p>
             </div>
          ) : error ? (
             <div className="glass card" style={{textAlign: 'center', borderColor: '#ef4444', borderWidth: '1px', padding: '4rem'}}>
                 <AlertTriangle size={64} color="#ef4444" style={{marginBottom: '1.5rem'}} />
                 <h2 style={{color: '#ef4444', marginBottom: '1rem'}}>Fallo de Sistema</h2>
                 <p style={{fontSize: '1.1rem', marginBottom: '2rem'}}>{error}</p>
                 <button className="btn-primary" onClick={() => window.location.reload()}>Reintentar</button>
             </div>
          ) : (
             <>
               <div style={{display: 'flex', justifyContent: 'center', marginBottom: '2.5rem'}}>
                  <div className="toggle-group">
                      <button 
                        className={clsx("toggle-btn", mode === 'video' && 'active')}
                        onClick={() => changeMode('video')}
                      >
                         <Video size={18} /> Video
                      </button>
                      <button 
                        className={clsx("toggle-btn", mode === 'camera' && 'active')}
                        onClick={() => changeMode('camera')}
                      >
                         <Camera size={18} /> Cámara
                         {mode === 'camera' && <span className="recording-dot" style={{marginLeft: '0.5rem', width: 6, height: 6}}></span>}
                      </button>
                      <button 
                        className={clsx("toggle-btn", mode === 'history' && 'active')}
                        onClick={() => changeMode('history')}
                      >
                         <PieChart size={18} /> Historial
                      </button>
                  </div>
               </div>

               {mode === 'history' ? (
                   <div style={{animation: 'fadeIn 0.5s ease-out'}}>
                       <HistoryStats history={history} onClear={() => setHistory([])} />
                   </div>
               ) : (
                   <div style={{display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '1.5rem', animation: 'fadeIn 0.5s ease-out'}}>
                       <div style={{minWidth: 0}}>
                           {mode === 'video' ? (
                               <VideoDetector 
                                    session={session} 
                                    onDetectionsUpdate={updateSessionStats} 
                                    onVideoLoad={handleVideoLoad} 
                                    onSnapshot={handleSnapshot}
                               />
                           ) : (
                               <CameraDetector session={session} onDetectionsUpdate={updateSessionStats} />
                           )}
                       </div>
                       <div style={{minWidth: 0}}>
                           <RealTimeStats currentDetections={currentDetections} />
                           
                           {/* Session Summary Mini Card */}
                           <div className="glass card" style={{marginTop: '1rem', padding: '1rem'}}>
                               <div style={{fontSize: '0.8rem', color: '#888', marginBottom: '0.5rem'}}>SESIÓN ACTUAL ({currentSource || 'Esperando entrada...'})</div>
                               <div style={{fontSize: '0.7rem', color: '#555', marginBottom: '0.5rem'}}>Frames con daño detectados</div>
                               <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.9rem'}}>
                                    <div style={{color: '#00FFFF'}}>Long: {sessionStats.longitudinal}</div>
                                    <div style={{color: '#FFBF00'}}>Trans: {sessionStats.transversal}</div>
                                    <div style={{color: '#FF00FF'}}>Coco: {sessionStats.cocodrilo}</div>
                                    <div style={{color: '#FF0000'}}>Bache: {sessionStats.bache}</div>
                               </div>
                           </div>
                       </div>
                   </div>
               )}
             </>
          )}
       </div>

       <footer style={{
           textAlign: 'center', 
           color: 'var(--color-text-dim)', 
           borderTop: '1px solid var(--glass-border)', 
           padding: '2rem',
           marginTop: 'auto',
           background: 'rgba(0,0,0,0.2)'
       }}>
           <div style={{marginBottom: '0.5rem', fontSize: '0.9rem'}}>© 2025 GUARD</div>
       </footer>
    </div>
  );
}

export default App;

