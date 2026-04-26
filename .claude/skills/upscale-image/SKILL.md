---
name: upscale-image
description: Improve the resolution / detail of an existing image by sending it as a reference to Google's Nano Banana (Gemini 2.5 Flash Image) API. Usage: /upscale-image <input_path> [output_path]
---

Improve the resolution and detail of the image referenced in: $ARGUMENTS

The first argument is the input image path (required). The second argument is the output path (optional — default: same directory, suffix `_upscaled.png`).

## Steps

1. Parse `$ARGUMENTS`:
   - `input_path`: required, must exist
   - `output_path`: optional; default `<input_dir>/<input_stem>_upscaled.png`
2. Verify the input file exists and is an image (png/jpg/jpeg/webp). If not, stop and tell the user.
3. Use the `GEMINI_API_KEY` environment variable.
4. Build the request payload in Python (so the base64 stays out of the shell). Detect the mime type from the extension (`.webp` → `image/webp`, `.jpg`/`.jpeg` → `image/jpeg`, `.png` → `image/png`):
   ```bash
   python3 -c "
   import base64, json, sys, mimetypes, pathlib
   p = pathlib.Path('<input_path>')
   ext = p.suffix.lower()
   mime = {'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'}.get(ext)
   if not mime:
       print('ERROR: unsupported image type', ext); sys.exit(1)
   b64 = base64.b64encode(p.read_bytes()).decode()
   payload = {
     'contents': [{
       'parts': [
         {'text': 'Upscale and enhance this image to higher resolution. Preserve the exact composition, framing, colors, text, symbols, and every detail of the original. Sharpen fine detail, remove compression artifacts, and improve clarity. Do not add, remove, restyle, or reinterpret any content. Output a photorealistic, high-resolution version of the same image.'},
         {'inlineData': {'mimeType': mime, 'data': b64}}
       ]
     }],
     'generationConfig': {'responseModalities': ['IMAGE', 'TEXT']}
   }
   pathlib.Path('/tmp/gemini_upscale_payload.json').write_text(json.dumps(payload))
   print('payload ready')
   "
   ```
5. Call the Gemini generateContent endpoint:
   ```bash
   curl -s -X POST \
     "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=$GEMINI_API_KEY" \
     -H "Content-Type: application/json" \
     -d @/tmp/gemini_upscale_payload.json \
     -o /tmp/gemini_upscale_response.json
   ```
6. Decode the base64 image from the response and save it to `<output_path>`:
   ```bash
   python3 -c "
   import json, base64, sys
   with open('/tmp/gemini_upscale_response.json') as f:
       data = json.load(f)
   if 'error' in data:
       print('ERROR:', data['error']); sys.exit(1)
   parts = data['candidates'][0]['content']['parts']
   saved = False
   for part in parts:
       if 'inlineData' in part:
           img_bytes = base64.b64decode(part['inlineData']['data'])
           with open('<output_path>', 'wb') as f:
               f.write(img_bytes)
           print('Saved')
           saved = True
           break
       elif 'text' in part:
           print('Model said:', part['text'])
   if not saved:
       print('ERROR: No image data in response'); sys.exit(1)
   "
   ```
7. Show the upscaled image to the user using the Read tool.
8. Print the input dimensions and the output dimensions side by side (use `python3 -c "from PIL import Image; ..."` or `file <path>`) so the user can verify the resolution actually went up.
9. Tell the user the output file path.

## Constraints

- Do NOT write to or modify `backend/.env` or `.claude/settings.local.json`.
- Do NOT overwrite the input file. If `output_path` would equal `input_path`, refuse and ask the user for a different path.
- Do NOT commit the upscaled image to git unless asked.
- Default output format: png.
- Gemini 2.5 Flash Image caps output around ~1024px on the long edge. If the source is already larger than that, warn the user that the result may not actually be higher resolution — this skill enhances detail/clarity but is not a true super-resolution upscaler. For true upscaling beyond 1024px, suggest a dedicated tool (Real-ESRGAN, Topaz, etc.).
- If `GEMINI_API_KEY` is missing or the call fails, inform the user clearly.
