# /// script
# requires-python = ">=3.12"
# dependencies = ["framesheet"]
# ///
"""A clip's page as a video: `uv run scripts/clip.py clip.html -o clip.mp4`.

The page is what `formmotion file.clip.js` writes. Every frame is shown in a headless browser (framesheet's) and
its picture goes to ffmpeg, which must be installed.
"""

import argparse
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

FACTS = re.compile(r"""<meta name="formmotion-clip" content='([^']+)'>""")


def facts_of(page: Path) -> dict:
    found = FACTS.search(page.read_text(encoding="utf-8")[:4000])
    if not found:
        sys.exit(f"error: {page} is no clip page: make one with `formmotion file.clip.js`")
    return json.loads(found.group(1))


def encoder(fps: float, out: str) -> subprocess.Popen[bytes]:
    if not shutil.which("ffmpeg"):
        sys.exit("error: ffmpeg is not installed")
    quality = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart"]
    command = ["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps), "-i", "-", *quality, out]
    return subprocess.Popen(command, stdin=subprocess.PIPE)


def render(page: Path, out: str) -> int:
    from framesheet import sources
    from framesheet.render import Session

    facts = facts_of(page)
    size, seconds, fps = tuple(facts["size"]), facts["seconds"], facts["fps"]
    count = round(seconds * fps)
    began = time.monotonic()
    with tempfile.TemporaryDirectory() as work:
        resolved = sources.resolve(page, Path(work))
        resolved.url += "#manual"
        ffmpeg = encoder(fps, out)
        assert ffmpeg.stdin is not None
        with Session(resolved, size=size, clock=False) as session:
            session.load()
            for i in range(count):
                session.js("t => globalThis.__draw(t)", i / fps)
                picture = io.BytesIO()
                session.capture().save(picture, "PNG", compress_level=1)
                ffmpeg.stdin.write(picture.getvalue())
        ffmpeg.stdin.close()
        code = ffmpeg.wait()
    print(f"{out}: {count} frames, {size[0]} x {size[1]}, {seconds} s, rendered in {time.monotonic() - began:.1f} s")
    return code


parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("page", type=Path)
parser.add_argument("-o", required=True, help="the video to write, for example clip.mp4")
arguments = parser.parse_args()
sys.exit(render(arguments.page.resolve(), arguments.o))
