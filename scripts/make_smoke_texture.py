"""Builds assets/img/smoke-puff.webp: a soft white smoke puff with an alpha channel,
used as a mask by assets/smoke.js. Re-run to regenerate (deterministic seed)."""
import numpy as np
from PIL import Image

S = 384
rng = np.random.default_rng(7)


def octave(cells):
    g = rng.random((cells, cells)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255.0


noise = sum(octave(c) * w for c, w in [(4, .5), (8, .25), (16, .14), (32, .07), (64, .04)])
noise = (noise - noise.min()) / (noise.max() - noise.min())

y, x = np.mgrid[0:S, 0:S].astype(np.float32)
cx = cy = (S - 1) / 2
d = np.sqrt(((x - cx) / (S * .5)) ** 2 + ((y - cy) / (S * .42)) ** 2)
edge = np.clip(1.0 - (d + (octave(6) - .5) * .55), 0, 1)
falloff = edge ** 1.25

billow = 1.0 - np.abs(noise * 2 - 1)            # rounded, cloud-like lumps
body = np.clip((noise * .55 + billow * .45 - .18) / .82, 0, 1)
alpha = np.clip(body ** 1.1 * falloff * 1.5, 0, 1) ** 1.15

rgba = np.zeros((S, S, 4), np.uint8)
rgba[..., :3] = 255
rgba[..., 3] = (alpha * 255).astype(np.uint8)
Image.fromarray(rgba, "RGBA").save("assets/img/smoke-puff.webp", "WEBP", quality=62, method=6)
print("saved", alpha.mean())
