#!/usr/bin/env python3
import os
import sys
import argparse
import base64
import requests

API_BASE = os.environ.get('API_BASE', 'http://localhost:5001')


def login_and_get_session(email: str, password: str) -> requests.Session:
    s = requests.Session()
    s.get(f"{API_BASE}/login")
    resp = s.post(f"{API_BASE}/login", data={'email': email, 'password': password})
    if resp.status_code not in (200, 302):
        raise RuntimeError(f"Login failed: HTTP {resp.status_code}")
    return s


def generate_user_api_key(session: requests.Session) -> str:
    resp = session.post(f"{API_BASE}/api/my/api-key")
    if resp.status_code != 201:
        raise RuntimeError(f"Failed to generate API key: HTTP {resp.status_code} - {resp.text}")
    data = resp.json()
    api_key = data.get('api_key')
    if not api_key:
        raise RuntimeError(f"API key not returned: {data}")
    return api_key


def enhance_with_api(api_key: str, image_path: str) -> dict:
    headers = {'X-API-Key': api_key}
    mime = 'image/jpeg'
    name = os.path.basename(image_path)
    if name.lower().endswith('.png'):
        mime = 'image/png'
    with open(image_path, 'rb') as f:
        files = {'image': (name, f, mime)}
        resp = requests.post(f"{API_BASE}/api/enhance-api", files=files, headers=headers)
    if resp.status_code != 200:
        raise RuntimeError(f"Enhance API failed: HTTP {resp.status_code} - {resp.text}")
    return resp.json()


def save_outputs(result: dict, out_dir: str):
    os.makedirs(out_dir, exist_ok=True)
    imgs = result.get('enhanced_images') or []
    for i, img_b64 in enumerate(imgs):
        try:
            _, b64data = img_b64.split(',', 1)
        except ValueError:
            continue
        data = base64.b64decode(b64data)
        out_path = os.path.join(out_dir, f"enhanced_{i}.png")
        with open(out_path, 'wb') as f:
            f.write(data)
    print(f"Saved {len(imgs)} enhanced images to {out_dir}")


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--email', required=True)
    p.add_argument('--password', required=True)
    p.add_argument('--image', required=True)
    p.add_argument('--out', default='api_enhanced_output')
    args = p.parse_args()

    if not os.path.exists(args.image):
        print(f"Image not found: {args.image}")
        sys.exit(1)

    print(f"Logging in as {args.email}...")
    session = login_and_get_session(args.email, args.password)
    print("Generating API key...")
    api_key = generate_user_api_key(session)
    print(f"API key acquired: {api_key[:8]}... (hidden)")
    print("Calling enhance API...")
    result = enhance_with_api(api_key, args.image)
    if not result.get('success'):
        print("Enhance failed:", result)
        sys.exit(2)
    save_outputs(result, args.out)
    print("Done")


if __name__ == '__main__':
    main() 