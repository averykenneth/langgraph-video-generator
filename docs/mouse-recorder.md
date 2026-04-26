
## JSONL format reference

Each line is a self-contained JSON object — read the file with any
streaming JSONL parser (`jq -c`, Python's `json.loads` per line, etc.).

### Common fields (every event)

| Field | Type    | Meaning |
|-------|---------|---------|
| `type` | string | `"move"`, `"click"`, or `"scroll"`. |
| `t`    | float  | Seconds since recording started, from a monotonic clock. Sub-millisecond precision (4 decimals). Use `t` to align cursor data with the video's playback time — frame at video time `t` is `frame_index = round(t * fps)`. |
| `x`    | number | Cursor X position **in the same pixel space as the captured video** (X11 root coordinates, multiplied by `KAZAM_MOUSE_SCALE` if set). Origin top-left of the virtual screen. |
| `y`    | number | Cursor Y position, same coordinate space as `x`. |

### Type-specific fields

**`type: "move"`** — pointer moved. Only `x`, `y`, `t`, `type`. Fired
once per OS-reported pointer movement (no throttling), so for an idle
mouse you'll see no events for long stretches; for fast motion you can
see ~100 Hz.

**`type: "click"`** — mouse button transition. Two events per click:
one with `pressed: true`, one with `pressed: false`. A drag is the
gap between them.

| Field | Type | Meaning |
|-------|------|---------|
| `button`  | string | pynput button name: `"Button.left"`, `"Button.right"`, `"Button.middle"`, or numbered side-buttons like `"Button.button8"`. |
| `pressed` | bool | `true` = button down, `false` = button up. |

**`type: "scroll"`** — wheel or touchpad scroll.

| Field | Type | Meaning |
|-------|------|---------|
| `dx` | int | Horizontal scroll delta. Positive = right, negative = left, `0` = vertical-only scroll. |
| `dy` | int | Vertical scroll delta. Positive = up (away from user), negative = down. |

### Tips for the auto-zoom post-processor

- **Focal point per frame:** for video frame at time `t_f`, find the
  most recent `move` event with `t <= t_f`; its `x, y` is the cursor
  position at that frame.
- **Strong attention signals:** `click` (especially `pressed: true`)
  and `scroll` events are good triggers for zooming in or holding zoom
  longer — they mean the user is doing something deliberate.
- **Smooth before zooming:** raw `move` events are noisy. Apply a
  low-pass filter (moving average over ~150 ms, or a critically-damped
  spring) before driving the camera, or zoom will jitter.
- **Idle gaps are fine:** if no `move` event sits between two frames,
  the cursor didn't move — keep using the last known position.