---
name: generate-image
description: Generate an image using Google's Nano Banana (Gemini) API. Usage: /generate-image "A VOR navigation rose on a sectional chart"
---

Generate an image based on the following prompt: $ARGUMENTS

## Steps
1. Use the `GEMINI_API_KEY` environment variable
2. Call the Gemini generateContent endpoint using curl:
   ```bash
   curl -s -X POST \
     "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=$GEMINI_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{
       "contents": [{
         "parts": [{"text": "<the user prompt>"}]
       }],
       "generationConfig": {
         "responseModalities": ["IMAGE", "TEXT"]
       }
     }'
   ```
3. Save the response JSON to `/tmp/gemini_response.json`, then decode the base64 image with Python:
   ```bash
   python3 -c "
   import json, base64, sys
   with open('/tmp/gemini_response.json') as f:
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
4. Save the image with a descriptive name (or `generated_image.png` by default)
5. Show the image to the user using the Read tool
6. Tell the user the file path of the saved image

## Constraints
- Do NOT write to or modify `backend/.env`
- Do NOT commit the generated image to git unless asked
- Default output format: png
- If the `GEMINI_API_KEY` is missing or the call fails, inform the user clearly
- Free tier: ~500 images/day via Google AI Studio
