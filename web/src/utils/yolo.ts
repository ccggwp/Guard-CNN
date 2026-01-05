import * as ort from 'onnxruntime-web';

// Config
ort.env.wasm.wasmPaths = "/";
ort.env.wasm.numThreads = 1;
ort.env.wasm.simd = false;
ort.env.wasm.proxy = false;



export interface Detection {
  box: [number, number, number, number]; // x, y, w, h
  label: string;
  conf: number;
  classId: number;
}

export const CLASSES = {
  0: "Grieta Longitudinal",
  1: "Grieta Transversal",
  2: "Piel de Cocodrilo",
  3: "Bache"
};

export const COLORS = {
  0: "#FFFF00",
  1: "#00BFFF",
  2: "#FF00FF",
  3: "#FF0000"
};

export const getColor = (id: number) => COLORS[id as keyof typeof COLORS] || "#FFFFFF";
export const getLabel = (id: number) => CLASSES[id as keyof typeof CLASSES] || "Desconocido";

export async function loadModel(path: string = "/model.enc"): Promise<ort.InferenceSession> {
  const options: ort.InferenceSession.SessionOptions = {
    executionProviders: ['webgpu', 'wasm'], // Prefer WebGPU
    graphOptimizationLevel: 'all'
  };

  try {
    // Fetch encrypted model
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Failed to fetch model: ${response.statusText}`);
    const arrayBuffer = await response.arrayBuffer();

    // Decrypt
    const modelData = await decryptModel(arrayBuffer);

    return await ort.InferenceSession.create(modelData, options);
  } catch (e) {
      console.warn("WebGPU/Decryption issues, falling back to WASM or retrying", e);
      try {
        // Retry fetch if buffer consumed or just reuse logic? logic reuse hard here without refactor, assume buffer consumed
        const response = await fetch(path);
        const arrayBuffer = await response.arrayBuffer();
        const modelData = await decryptModel(arrayBuffer);
        return await ort.InferenceSession.create(modelData, { executionProviders: ['wasm'] });
      } catch (err) {
          throw new Error("Critical Error loading model: " + err);
      }
  }
}

async function decryptModel(encryptedData: ArrayBuffer): Promise<ArrayBuffer> {
    const salt = new TextEncoder().encode('Salt_Value_123'); // Must match Python script
    const password = new TextEncoder().encode('SuperSeguroKey_FN_Project_2025'); // Must match Python script

    const keyMaterial = await window.crypto.subtle.importKey(
        "raw",
        password,
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
    );

    const key = await window.crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: salt,
            iterations: 100000,
            hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
    );

    // Python script output: nonce (12 bytes) + ciphertext
    const nonce = encryptedData.slice(0, 12);
    const ciphertext = encryptedData.slice(12);

    try {
        const decrypted = await window.crypto.subtle.decrypt(
            {
                name: "AES-GCM",
                iv: nonce
            },
            key,
            ciphertext
        );
        return decrypted;
    } catch (e) {
        throw new Error("Decryption failed. Validate key/salt.");
    }
}

// Preprocessing
function preprocess(image: HTMLImageElement | HTMLVideoElement, width: number, height: number): Float32Array {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas context failed");
  
  ctx.drawImage(image, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const { data } = imageData;
  
  const input = new Float32Array(1 * 3 * width * height);
  
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4 + 0] / 255.0;
    const g = data[i * 4 + 1] / 255.0;
    const b = data[i * 4 + 2] / 255.0;
    
    // NCHW
    input[i] = r;
    input[width * height + i] = g;
    input[2 * width * height + i] = b;
  }
  
  return input;
}

// Inference
export async function runInference(session: ort.InferenceSession, image: HTMLImageElement | HTMLVideoElement): Promise<Detection[]> {
  const modelWidth = 640;
  const modelHeight = 640;
  
  // Prepare input (preprocess)
  const float32Data = preprocess(image, modelWidth, modelHeight);
  const inputTensor = new ort.Tensor('float32', float32Data, [1, 3, modelHeight, modelWidth]);
  
  const feeds: Record<string, ort.Tensor> = {};
  feeds[session.inputNames[0]] = inputTensor;
  
  // const start = performance.now();
  const results = await session.run(feeds);
  // const end = performance.now();
  // console.log(`Inference time: ${end - start}ms`);

  const output = results[session.outputNames[0]]; 
  
  const width = (image instanceof HTMLVideoElement) ? image.videoWidth : image.naturalWidth || image.width;
  const height = (image instanceof HTMLVideoElement) ? image.videoHeight : image.naturalHeight || image.height;
  
  return processOutput(output.data as Float32Array, width, height);
}

function processOutput(data: Float32Array, imgW: number, imgH: number): Detection[] {
    // [1, 8, 8400]
    const numAnchors = 8400;
    const numClass = 4;
    const stride = numAnchors; 
    
    const boxes: Detection[] = [];
    
    for (let i = 0; i < numAnchors; i++) {
        // Find max class score
        let maxScore = -Infinity;
        let maxClass = -1;
        
        for (let c = 0; c < numClass; c++) {
            const score = data[(4 + c) * stride + i];
            if (score > maxScore) {
                maxScore = score;
                maxClass = c;
            }
        }
        
        if (maxScore > 0.40) { // Threshold 0.40 matches user script
            const cx = data[0 * stride + i];
            const cy = data[1 * stride + i];
            const w = data[2 * stride + i];
            const h = data[3 * stride + i];
            
            const x = cx - w / 2;
            const y = cy - h / 2;
            
            const scaleX = imgW / 640;
            const scaleY = imgH / 640;
            
            boxes.push({
                box: [x * scaleX, y * scaleY, w * scaleX, h * scaleY],
                conf: maxScore,
                classId: maxClass,
                label: getLabel(maxClass)
            });
        }
    }
    
    return nms(boxes);
}

function iou(box1: number[], box2: number[]) {
    const [x1, y1, w1, h1] = box1;
    const [x2, y2, w2, h2] = box2;
    
    const xi1 = Math.max(x1, x2);
    const yi1 = Math.max(y1, y2);
    const xi2 = Math.min(x1 + w1, x2 + w2);
    const yi2 = Math.min(y1 + h1, y2 + h2);
    
    const interArea = Math.max(0, xi2 - xi1) * Math.max(0, yi2 - yi1);
    const box1Area = w1 * h1;
    const box2Area = w2 * h2;
    
    const union = box1Area + box2Area - interArea;
    if (union === 0) return 0;
    return interArea / union;
}

function nms(boxes: Detection[], iouThresh = 0.45): Detection[] {
    boxes.sort((a, b) => b.conf - a.conf);
    const result: Detection[] = [];
    const active = new Array(boxes.length).fill(true);
    
    for (let i = 0; i < boxes.length; i++) {
        if (!active[i]) continue;
        result.push(boxes[i]);
        
        for (let j = i + 1; j < boxes.length; j++) {
            if (active[j]) {
                if (iou(boxes[i].box, boxes[j].box) > iouThresh) {
                    active[j] = false;
                }
            }
        }
    }
    return result;
}

export function drawDetections(ctx: CanvasRenderingContext2D, detections: Detection[]) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    // ctx.font = 'bold 16px "Outfit", sans-serif';
    ctx.font = 'bold 16px sans-serif'; // Outfit might not load in canvas immediately if not careful
    ctx.lineWidth = 3;
    
    detections.forEach(det => {
        const [x, y, w, h] = det.box;
        const color = getColor(det.classId);
        
        // Box
        ctx.strokeStyle = color;
        ctx.strokeRect(x, y, w, h);
        
        // Label background
        const text = `${det.label} ${Math.round(det.conf * 100)}%`;
        const textMetrics = ctx.measureText(text);
        const textWidth = textMetrics.width;
        const textHeight = 20;
        
        ctx.fillStyle = color;
        ctx.fillRect(x, y - textHeight - 4, textWidth + 10, textHeight + 4);
        
        // Label text
        ctx.fillStyle = '#000000';
        ctx.fillText(text, x + 5, y - 6);
    });
}


