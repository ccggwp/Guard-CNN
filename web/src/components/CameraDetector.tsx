import { useRef, useState, useEffect } from 'react';
import * as ort from 'onnxruntime-web';
import { runInference, drawDetections, type Detection } from '../utils/yolo';
import { Camera, StopCircle } from 'lucide-react';

interface Props {
  session: ort.InferenceSession | null;
  onDetectionsUpdate?: (detections: Detection[]) => void;
}

export default function CameraDetector({ session, onDetectionsUpdate }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isActive, setIsActive] = useState(false);
  
  // Use a ref to track active state inside the animation loop
  const activeRef = useRef(false);
  
  const [fps, setFps] = useState(0);
  const requestRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);

  const startCamera = async () => {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        });
        streamRef.current = stream;
        if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play();
            
            setIsActive(true);
            activeRef.current = true;
            
            detectFrame();
        }
    } catch (err) {
        console.error("Error accessing camera:", err);
        alert("No se pudo acceder a la cámara. Verifique permisos.");
    }
  };

  const stopCamera = () => {
      if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => track.stop());
          streamRef.current = null;
      }
      setIsActive(false);
      activeRef.current = false;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      // Clear canvas
      if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
  };

  const detectFrame = async () => {
    if (!activeRef.current || !videoRef.current || !canvasRef.current || !session) return;
    
    // Performance measurement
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
    } catch (e) {
        console.error("Inference error:", e);
    }
    
    const endTime = performance.now();
    const dt = endTime - startTime;
    if (dt > 0) setFps(Math.round(1000 / dt));
    
    requestRef.current = requestAnimationFrame(detectFrame);
  };

  // Cleanup
  useEffect(() => {
     return () => {
         stopCamera();
     };
  }, []);

  return (
    <div className="glass card">
       <div className="section-title">
         <Camera color="var(--color-primary)" />
         Cámara en Vivo
       </div>
       
       <div className="video-container">
          <div className="video-wrapper" style={{minHeight: '400px', background: '#000', borderRadius: '0.5rem', overflow: 'hidden'}}>
             {!isActive && (
                 <div style={{
                     position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', 
                     display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: '#666'
                 }}>
                     <p>Cámara apagada</p>
                 </div>
             )}
             <video 
                ref={videoRef} 
                style={{width: '100%', height: '100%', objectFit: 'cover', display: isActive ? 'block' : 'none'}} 
                muted
                playsInline
             />
             <canvas ref={canvasRef} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
          </div>
          
          <div style={{marginTop: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              {!isActive ? (
                  <button className="btn-primary" onClick={startCamera}>
                      <Camera size={20} />
                      Iniciar Cámara
                  </button>
              ) : (
                  <button className="btn-primary" style={{background: '#ef4444'}} onClick={stopCamera}>
                      <StopCircle size={20} />
                      Detener
                  </button>
              )}
              
              {isActive && (
                <div style={{
                    fontVariantNumeric: 'tabular-nums', 
                    fontWeight: 600, 
                    color: fps > 25 ? '#00e600' : '#ff9900',
                    display: 'flex', 
                    flexDirection: 'column',
                    alignItems: 'end'
                }}>
                   <span style={{fontSize: '0.8rem', color: '#888'}}>VELOCIDAD DE INFERENCIA</span>
                   {fps} FPS
                </div>
              )}
          </div>
       </div>
    </div>
  );
}
