from ultralytics import YOLO
import shutil
import os

def export_model():
    print("Loading model...")
    # Path to the .pt file
    pt_path = 'models/best_model.pt'
    
    if not os.path.exists(pt_path):
        print(f"Error: {pt_path} does not exist.")
        return

    model = YOLO(pt_path)

    print("Exporting to ONNX...")
    # Export to ONNX
    # We use a fixed size 640x640 usually for best compatibility with web parsers
    # opset 12 is usually safe for web
    path = model.export(format='onnx', imgsz=640, opset=12)
    
    # Path returned is usually the absolute path to the onnx file
    print(f"Exported to: {path}")

    # Destination
    dest_dir = 'web/public'
    dest_file = 'model.onnx'
    dest_path = os.path.join(dest_dir, dest_file)

    os.makedirs(dest_dir, exist_ok=True)

    if isinstance(path, str) and os.path.exists(path):
        shutil.move(path, dest_path)
        print(f"Model moved to {dest_path}")
    else:
        # Fallback check
        assumed_path = pt_path.replace('.pt', '.onnx')
        if os.path.exists(assumed_path):
             shutil.move(assumed_path, dest_path)
             print(f"Model moved to {dest_path}")
        else:
            print("Could not locate onnx file to move.")

if __name__ == "__main__":
    export_model()
