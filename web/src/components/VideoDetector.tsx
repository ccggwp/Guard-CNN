
import { useRef, useState, useEffect } from 'react';
import * as ort from 'onnxruntime-web';
import { runInference, drawDetections, type Detection, getColor } from '../utils/yolo';
import { Upload, Play, Pause } from 'lucide-react';

interface Props {
  session: ort.InferenceSession | null;
  onDetectionsUpdate?: (detections: Detection[]) => void;
  onVideoLoad?: (name: string) => void;
  onSnapshot?: (image: string, detections: Detection[]) => void;
}

export default function VideoDetector({ session, onDetectionsUpdate, onVideoLoad, onSnapshot }: Props) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [fps, setFps] = useState(0);
  const requestRef = useRef<number>(0);
  const lastSnapshotTime = useRef<number>(0);

  // Timeline state
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const url = URL.createObjectURL(file);
      setVideoUrl(url);
      setIsPlaying(false);
      lastSnapshotTime.current = 0; // Reset snapshot timer
      setCurrentTime(0);
      setDuration(0);
      if (onVideoLoad) onVideoLoad(file.name);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
        setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleDurationChange = () => {
    if (videoRef.current) {
        setDuration(videoRef.current.duration);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoRef.current) {
        videoRef.current.currentTime = time;
        setCurrentTime(time);
    }
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const detectFrame = async () => {
    if (!videoRef.current || !canvasRef.current || !session) return;
    
    // Safety check: if paused, stop unless we want to process a single frame on seek?
    // For now, only process when playing.
    if (videoRef.current.paused || videoRef.current.ended) {
        return; 
    }
    
    const startTime = performance.now();

    if (canvasRef.current.width !== videoRef.current.videoWidth) {
      canvasRef.current.width = videoRef.current.videoWidth;
      canvasRef.current.height = videoRef.current.videoHeight;
    }

    try {
        const detections = await runInference(session, videoRef.current);
        
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
            drawDetections(ctx, detections);
        }
        
        if (onDetectionsUpdate) onDetectionsUpdate(detections);

        // Snapshot logic...
        if (onSnapshot && detections.length > 0) {
            const now = Date.now();
            if (now - lastSnapshotTime.current > 2000) { 
                 const target = detections.reduce((prev, current) => (prev.conf > current.conf) ? prev : current);
                 const padding = 20;
                 let [x, y, w, h] = target.box;
                 const startX = Math.max(0, x - padding);
                 const startY = Math.max(0, y - padding);
                 const endX = Math.min(videoRef.current.videoWidth, x + w + padding);
                 const endY = Math.min(videoRef.current.videoHeight, y + h + padding);
                 const cropW = endX - startX;
                 const cropH = endY - startY;

                 if (cropW > 0 && cropH > 0) {
                     const snapCanvas = document.createElement('canvas');
                     snapCanvas.width = cropW;
                     snapCanvas.height = cropH;
                     const snapCtx = snapCanvas.getContext('2d');
                     if (snapCtx) {
                        snapCtx.drawImage(videoRef.current, startX, startY, cropW, cropH, 0, 0, cropW, cropH);
                        const color = getColor(target.classId);
                        snapCtx.strokeStyle = color;
                        snapCtx.lineWidth = 3;
                        snapCtx.strokeRect(x - startX, y - startY, w, h);
                        const imageUrl = snapCanvas.toDataURL('image/jpeg', 0.8);
                        onSnapshot(imageUrl, [target]); 
                        lastSnapshotTime.current = now;
                     }
                 }
            }
        }
    } catch(e) {
        console.error("Inference error", e);
    }
    
    const endTime = performance.now();
    const dt = endTime - startTime;
    if (dt > 0) setFps(Math.round(1000 / dt));
    
    // Recurse ONLY if still playing
    if (!videoRef.current.paused && !videoRef.current.ended) {
        if ('requestVideoFrameCallback' in videoRef.current) {
            (videoRef.current as any).requestVideoFrameCallback(detectFrame);
        } else {
            requestRef.current = requestAnimationFrame(detectFrame);
        }
    }
  };

  // Trigger loop when playing state changes
  useEffect(() => {
      if (isPlaying && videoRef.current && !videoRef.current.paused) {
          detectFrame();
      }
  }, [isPlaying]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current.play().then(() => {
          setIsPlaying(true);
          // Loop triggered by useEffect above
      }).catch(console.error);
    }
  };

  // Cleanup
  useEffect(() => {
     return () => {
         if (requestRef.current) cancelAnimationFrame(requestRef.current);
         setIsPlaying(false);
     };
  }, []);

  return (
    <div className="glass card">
       <div className="section-title" style={{color: '#fff'}}>
         <Upload color="var(--color-primary)" />
         Detección de Video
       </div>
       
       {!videoUrl ? (
         <label className="upload-zone">
            <input type="file" accept="video/*" onChange={handleFileChange} hidden />
            <div style={{fontSize: '1.2rem', fontWeight: 500, marginBottom: '0.5rem'}}>
               Selecciona o arrastra un video
            </div>
            <div style={{color: 'var(--color-text-dim)'}}>
               Formatos soportados: MP4, AVI, MOV
            </div>
         </label>
       ) : (
         <div className="video-container">
            <div className="video-wrapper">
               <video 
                  ref={videoRef} 
                  src={videoUrl} 
                  style={{width: '100%', display: 'block'}} 
                  onEnded={() => setIsPlaying(false)}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleDurationChange}
                  controls={false}
                  muted
                  playsInline 
               />
               <canvas ref={canvasRef} />
            </div>
            
            {/* Timeline Control */}
            <div style={{marginTop: '1rem', background: 'rgba(0,0,0,0.2)', borderRadius: '0.5rem', padding: '0.75rem', border: '1px solid rgba(255,255,255,0.05)'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
                    <span style={{fontSize: '0.8rem', fontFamily: 'monospace', color: '#aaa', minWidth: '40px'}}>{formatTime(currentTime)}</span>
                    <div style={{flex: 1, position: 'relative', display: 'flex', alignItems: 'center'}}>
                        <input 
                            type="range" 
                            min="0" 
                            max={duration || 100} 
                            value={currentTime} 
                            onChange={handleSeek}
                            style={{
                                width: '100%',
                                height: '4px', 
                                background: `linear-gradient(to right, var(--color-primary) ${(currentTime / (duration || 1)) * 100}%, #444 0%)`,
                                borderRadius: '2px',
                                appearance: 'none',
                                cursor: 'pointer',
                                outline: 'none'
                            }} 
                            className="custom-range"
                        />
                    </div>
                    <span style={{fontSize: '0.8rem', fontFamily: 'monospace', color: '#aaa', minWidth: '40px'}}>{formatTime(duration)}</span>
                </div>
            </div>

            <div style={{marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <button className="btn-primary" onClick={togglePlay}>
                   {isPlaying ? <Pause size={20} /> : <Play size={20} />}
                   {isPlaying ? "Pausar" : "Reproducir"}
                </button>
                
                <div style={{
                    fontVariantNumeric: 'tabular-nums', 
                    fontWeight: 600, 
                    color: fps > 25 ? '#00e600' : '#ff9900', // Green if fast
                    display: 'flex', 
                    flexDirection: 'column',
                    alignItems: 'end'
                }}>
                   <span style={{fontSize: '0.8rem', color: '#888'}}>VELOCIDAD DE INFERENCIA</span>
                   {fps} FPS
                </div>
                
                <button className="btn-primary" style={{background: '#27272a'}} onClick={() => {
                  setVideoUrl(null);
                  setIsPlaying(false);
                  setCurrentTime(0);
                  setDuration(0);
                }}>
                   Cambiar Video
                </button>
            </div>
         </div>
       )}
    </div>
  );
}
