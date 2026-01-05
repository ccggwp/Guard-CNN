import cv2
import numpy as np
import time
import os
import threading
import torch

# Intentamos importar YOLO
try:
    from ultralytics import YOLO
except ImportError:
    raise ImportError("Necesitas instalar la librería: pip install ultralytics")

class PotholeDetectorAI:
    def __init__(self, model_path, video_path):
        """
        Sistema de detección de daños viales (Estilo RDD)
        Optimizado con GPU, Threading y Textos en Español.
        """
        # --- CONFIGURACIÓN DE GPU ---
        self.device = 'cuda' if torch.cuda.is_available() else 'cpu'
        self.print_gpu_info()

        self.model_path = model_path
        self.video_path = video_path
        
        self.model = None
        self.cap = None
        
        # --- DEFINICIÓN DE CLASES (TRADUCIDAS) ---
        # El modelo original usa: 0:Longitudinal, 1:Transverse, 2:Alligator, 3:Potholes
        self.CLASSES_ES = {
            0: "Grieta Longitudinal",
            1: "Grieta Transversal",
            2: "Piel de Cocodrilo",
            3: "Bache"
        }
        
        # Colores específicos para cada daño (Formato BGR)
        self.CLASS_COLORS = {
            0: (0, 255, 255),   # Amarillo para grietas long.
            1: (255, 191, 0),   # Azul cielo para transv.
            2: (255, 0, 255),   # Magenta para cocodrilo
            3: (0, 0, 255)      # Rojo puro para baches
        }

        # Variables de control de hilos
        self.frame_to_process = None 
        # Ahora prediction_result guardará una LISTA de detecciones
        self.prediction_result = [] 
        self.lock = threading.Lock() 
        self.stopped = False 
        self.new_frame_available = False
        
        # Estilos Generales UI
        self.COLOR_TEXT = (255, 255, 255) # Blanco
        self.COLOR_HUD = (30, 30, 30)     # Gris oscuro fondo
        self.COLOR_SAFE = (0, 200, 0)     # Verde seguro
        
        # Estadísticas
        self.fps = 0
        self.frame_count = 0
        self.start_time = time.time()

    def print_gpu_info(self):
        print("----------------------------------------------------")
        if self.device == 'cuda':
            print(f"[SISTEMA] GPU NVIDIA DETECTADA: {torch.cuda.get_device_name(0)}")
            print("[MODO] Aceleración PyTorch ACTIVADA.")
        else:
            print("[ALERTA] No se detectó GPU NVIDIA. Ejecutando en CPU.")
        print("----------------------------------------------------")

    def load_resources(self):
        print(f"[CARGANDO] Iniciando motor YOLO RDD en segundo plano...")
        if not os.path.exists(self.model_path):
            raise FileNotFoundError(f"No se encontró el modelo: {self.model_path}")
            
        try:
            self.model = YOLO(self.model_path)
            self.model.to(self.device)
            print(f"[OK] Modelo cargado exitosamente en {self.device.upper()}.")
        except Exception as e:
            raise Exception(f"Error cargando el archivo .pt: {e}")

        self.cap = cv2.VideoCapture(self.video_path)
        if not self.cap.isOpened():
            raise FileNotFoundError(f"No se pudo abrir video: {self.video_path}")

    def continuous_inference(self):
        """
        Cerebro de la IA (Ejecuta en paralelo).
        """
        print("[HILO] IA lista. Esperando imágenes...")
        while not self.stopped:
            if self.new_frame_available:
                with self.lock:
                    local_frame = self.frame_to_process.copy()
                    self.new_frame_available = False 
                
                try:
                    # 1. Redimensionar explícitamente a 640x640 como en el código del dueño
                    # Aunque YOLO lo hace auto, hacerlo manual asegura consistencia
                    img_resized = cv2.resize(local_frame, (640, 640), interpolation=cv2.INTER_AREA)
                    
                    # 2. Inferencia
                    # conf=0.4 es un buen umbral, ajústalo si detecta mucho o poco
                    results = self.model.predict(img_resized, conf=0.4, verbose=False, device=self.device)
                    
                    # 3. Procesar resultados
                    detections = self.process_prediction(results[0], local_frame.shape)
                    
                    self.prediction_result = detections
                except Exception as e:
                    print(f"Error en IA: {e}")
            else:
                time.sleep(0.001)

    def process_prediction(self, result, original_shape):
        """
        Convierte los resultados de YOLO a nuestra estructura de datos en Español.
        """
        detections = []
        orig_h, orig_w = original_shape[:2]
        
        # Si hay detecciones
        if len(result.boxes) > 0:
            for box in result.boxes:
                # Obtener clase y confianza
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                
                # Obtener etiqueta traducida
                label_es = self.CLASSES_ES.get(cls_id, "Daño Desconocido")
                
                # Obtener coordenadas normalizadas (0-1) o absolutas
                # Al haber redimensionado a 640 para la IA, YOLO devuelve coords sobre 640.
                # Pero como le pasamos la imagen redimensionada al 'predict', 
                # debemos escalar las cajas de vuelta al tamaño original del video.
                
                # YOLO devuelve xyxy respecto a la imagen de entrada (640x640)
                x1_640, y1_640, x2_640, y2_640 = box.xyxy[0].tolist()
                
                # Factores de escala
                scale_x = orig_w / 640
                scale_y = orig_h / 640
                
                x = int(x1_640 * scale_x)
                y = int(y1_640 * scale_y)
                w = int((x2_640 - x1_640) * scale_x)
                h = int((y2_640 - y1_640) * scale_y)
                
                detections.append({
                    "label": label_es,
                    "conf": conf,
                    "box": (x, y, w, h),
                    "class_id": cls_id
                })

        return detections

    def draw_hud(self, frame, detections):
        height, width = frame.shape[:2]
        
        # --- BARRA SUPERIOR ---
        cv2.rectangle(frame, (0, 0), (width, 50), self.COLOR_HUD, -1)
        cv2.line(frame, (0, 50), (width, 50), (100, 100, 100), 1)
        
        cv2.putText(frame, "DETECTOR DE DAÑOS VIALES", (20, 32), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, self.COLOR_TEXT, 2)

        # Indicador FPS
        color_fps = self.COLOR_SAFE if self.fps > 25 else (0, 0, 255)
        cv2.putText(frame, f"FPS: {self.fps:.0f}", (width - 150, 32), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, color_fps, 2)

        # --- DIBUJAR CAJAS Y ETIQUETAS ---
        damage_found = False
        
        for det in detections:
            damage_found = True
            x, y, w, h = det["box"]
            label = det["label"]
            conf = det["conf"]
            cls_id = det["class_id"]
            
            # Color según el tipo de daño
            color = self.CLASS_COLORS.get(cls_id, (255, 255, 255))
            
            # Caja
            cv2.rectangle(frame, (x, y), (x+w, y+h), color, 2)
            
            # Fondo para texto
            text_str = f"{label} {conf*100:.0f}%"
            (tw, th), _ = cv2.getTextSize(text_str, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 1)
            cv2.rectangle(frame, (x, y - 25), (x + tw + 10, y), color, -1)
            
            # Texto
            cv2.putText(frame, text_str, (x + 5, y - 5), 
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0,0,0), 2) # Texto negro para contraste

        # --- BARRA INFERIOR (ESTADO) ---
        cv2.rectangle(frame, (0, height-50), (width, height), self.COLOR_HUD, -1)
        
        if damage_found:
            msg = f"ALERTA: {len(detections)} DAÑO(S) IDENTIFICADO(S)"
            cv2.putText(frame, msg, (20, height-15), 
                        cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
        else:
            cv2.putText(frame, "ESTADO: CALZADA SEGURA", (20, height-15), 
                        cv2.FONT_HERSHEY_SIMPLEX, 0.8, self.COLOR_SAFE, 2)

    def run(self, speed_factor=0.8):
        self.load_resources()
        
        t = threading.Thread(target=self.continuous_inference, daemon=True)
        t.start()
        
        window_name = 'Monitor de Carretera (Presiona Q para salir)'
        cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)
        cv2.resizeWindow(window_name, 1024, 768)

        video_fps = self.cap.get(cv2.CAP_PROP_FPS)
        if video_fps == 0: video_fps = 30
        
        wait_time = int((1000 / video_fps) / speed_factor)
        
        print(f"[INFO] Iniciando análisis a {speed_factor}x velocidad...")

        while self.cap.isOpened():
            ret, frame = self.cap.read()
            
            # Bucle infinito
            if not ret:
                self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                continue

            # Enviar a IA
            if not self.new_frame_available:
                with self.lock:
                    self.frame_to_process = frame.copy() 
                    self.new_frame_available = True

            # Dibujar resultados actuales
            current_detections = self.prediction_result
            self.draw_hud(frame, current_detections)

            # FPS
            self.frame_count += 1
            elapsed = time.time() - self.start_time
            if elapsed > 1:
                self.fps = self.frame_count / elapsed
                self.frame_count = 0
                self.start_time = time.time()

            cv2.imshow(window_name, frame)

            if cv2.waitKey(wait_time) & 0xFF == ord('q'):
                break
        
        self.stopped = True
        self.cap.release()
        cv2.destroyAllWindows()
        print("[FIN] Sistema finalizado.")

if __name__ == "__main__":
    # --- AJUSTES ---
    VIDEO = "../videos/v5.mp4"         # Tu video
    MODELO = "../models/best_model.pt"       # Tu modelo
    VELOCIDAD = 0.8          # Velocidad de reproducción
    
    try:
        app = PotholeDetectorAI(MODELO, VIDEO)
        app.run(speed_factor=VELOCIDAD)
    except Exception as e:
        print(f"\n[ERROR]: {e}")