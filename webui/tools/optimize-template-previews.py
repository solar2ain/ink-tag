"""Encode the rendered previews as lossless WebP, checking the decoded pixels."""

import io
import sys
from pathlib import Path

from PIL import Image


def optimize(path: Path) -> None:
    with Image.open(path) as image:
        source = image.convert("RGBA")
        output = io.BytesIO()
        source.save(output, "WEBP", lossless=True, method=4, exact=True)
        with Image.open(output) as encoded:
            if encoded.convert("RGBA").tobytes() != source.tobytes():
                raise ValueError(f"Thumbnail pixels changed during encoding: {path.name}")
        path.with_suffix(".webp").write_bytes(output.getvalue())
    path.unlink()


if __name__ == "__main__":
    for filename in sorted(Path(sys.argv[1]).glob("*.png")):
        optimize(filename)
