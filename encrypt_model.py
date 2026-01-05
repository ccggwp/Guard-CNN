import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
import secrets
import base64

def encrypt_model():
    input_path = 'web/public/model.onnx'
    output_path = 'web/public/model.enc'
    
    if not os.path.exists(input_path):
        print(f"Error: {input_path} not found.")
        return

    print("Generating secure key...")
    # This is a hardcoded "secret" that will be shared with the frontend.
    # In a real production environment, you might fetch this from a secure API after auth.
    password = b"SuperSeguroKey_FN_Project_2025" 
    salt = b'Salt_Value_123' # Fixed salt for deterministic key generation for this demo
    
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=100000,
    )
    key = kdf.derive(password)
    
    aesgcm = AESGCM(key)
    nonce = os.urandom(12) # 96-bit nonce
    
    print(f"Reading {input_path}...")
    with open(input_path, 'rb') as f:
        data = f.read()

    print("Encrypting...")
    ct = aesgcm.encrypt(nonce, data, None)
    
    # Save the file as: nonce + ciphertext
    final_data = nonce + ct
    
    with open(output_path, 'wb') as f:
        f.write(final_data)
        
    print(f"Encrypted model saved to {output_path}")
    
    # Clean up original if desired (commented out for safety)
    # os.remove(input_path) 
    # print("Original model removed from public access.")

if __name__ == "__main__":
    encrypt_model()
