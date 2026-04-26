---
name: super-resolution
description: True super-resolution upscale (2x / 3x / 4x) of an image using Real-ESRGAN ncnn-vulkan. Use this when the source is already >1024px or when /upscale-image (Gemini) cannot exceed the input resolution. Usage: /super-resolution <input_path> [scale] [output_path]
---

True super-resolution upscale of the image referenced in: $ARGUMENTS

The first argument is the input image path (required). The second argument is the scale factor — `2`, `3`, or `4` (optional, default `4`). The third argument is the output path (optional, default `<input_dir>/<input_stem>_x<scale>.png`).

Unlike `/upscale-image` (which uses Gemini and is capped near 1024px), this skill runs Real-ESRGAN locally via the `realesrgan-ncnn-vulkan` binary and does true super-resolution that scales the source dimensions by the given factor. It preserves composition exactly — it cannot hallucinate new content.

## Steps

1. Parse `$ARGUMENTS`:
   - `input_path`: required, must exist and be png/jpg/jpeg/webp.
   - `scale`: optional, one of `2`, `3`, `4` — default `4`.
   - `output_path`: optional; default `<input_dir>/<input_stem>_x<scale>.png`. Refuse if it would equal `input_path`.
2. Check the binary is installed:
   ```bash
   which realesrgan-ncnn-vulkan
   ```
   If missing, stop and tell the user to install it. Show this exact snippet (do NOT run it yourself — it downloads ~30MB):
   ```bash
   # Linux x64 — one-time install
   mkdir -p ~/tools/realesrgan && cd ~/tools/realesrgan
   curl -LO https://github.com/xinntao/Real-ESRGAN-ncnn-vulkan/releases/download/v0.2.5.0/realesrgan-ncnn-vulkan-20220424-ubuntu.zip
   unzip realesrgan-ncnn-vulkan-20220424-ubuntu.zip
   chmod +x realesrgan-ncnn-vulkan
   sudo ln -sf "$PWD/realesrgan-ncnn-vulkan" /usr/local/bin/realesrgan-ncnn-vulkan
   ```
   The binary ships with model weights (`models/` next to the binary). It uses Vulkan; on a CPU-only machine fall back to `-g -1` (CPU mode) which the skill already passes via the model selection if needed.
3. Pick the model based on scale:
   - `2` → `realesrgan-x4plus` with `-s 2` is invalid; instead use `realesr-animevideov3` for `2`/`3`/`4`, OR use `realesrgan-x4plus` and downscale. For photos default to `realesrgan-x4plus`. For scale `2` or `3`, run at `4` then downscale with PIL to the requested factor (cleaner than the half-baked native 2x model).
4. Run the upscaler. Default photo path:
   ```bash
   realesrgan-ncnn-vulkan -i "<input_path>" -o /tmp/sr_x4.png -n realesrgan-x4plus -s 4 -f png
   ```
5. If `scale` is `2` or `3`, downscale `/tmp/sr_x4.png` to the requested factor using PIL:
   ```bash
   python3 -c "
   from PIL import Image
   src = Image.open('<input_path>')
   x4 = Image.open('/tmp/sr_x4.png')
   target = (src.width * <scale>, src.height * <scale>)
   x4.resize(target, Image.LANCZOS).save('<output_path>')
   "
   ```
   For scale `4`, just move `/tmp/sr_x4.png` to `<output_path>`.
6. Print input vs output dimensions and file sizes so the user can verify:
   ```bash
   python3 -c "
   from PIL import Image
   import os
   for label, p in [('input', '<input_path>'), ('output', '<output_path>')]:
       im = Image.open(p)
       print(f'{label}: {im.width}x{im.height}  {os.path.getsize(p)//1024} KB')
   "
   ```
7. Show the upscaled image to the user using the Read tool.
8. Tell the user the output file path.

## Constraints

- Do NOT overwrite the input file. Refuse if `output_path` resolves to `input_path`.
- Do NOT commit the upscaled image to git unless asked.
- Default output format: png (lossless — important for downstream compositing).
- Real-ESRGAN runs locally, no API key, no network call after the binary is installed.
- For text-heavy aviation imagery (charts, instrument panels), `realesrgan-x4plus` is the right model. Do NOT use the anime model for those.
- If the user explicitly wants to enhance/restyle (not just upscale pixels), tell them to use `/upscale-image` instead — Gemini reinterprets, Real-ESRGAN does not.
