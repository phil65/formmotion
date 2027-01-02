# /// script
# requires-python = ">=3.12"
# dependencies = ["framesheet"]
# ///
"""A clip's page as a video: `uv run scripts/clip.py clip.html -o clip.mp4`.

The page is what `formmotion file.clip.js` writes. Every frame is shown in a headless browser (framesheet's) and
its picture goes to ffmpeg, which must be installed.
"""

import argparse
import html
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

FACTS = re.compile(r'<meta name="formmotion-clip" content="([^"]+)">')


def facts_of(page: Path) -> dict:
    with page.open(encoding="utf-8") as handle:
        found = FACTS.search(handle.read(4096))
    if not found:
        sys.exit(f"error: {page} is no clip page: make one with `formmotion file.clip.js`")
    return json.loads(html.unescape(found.group(1)))


def encoder(fps: float, out: str) -> subprocess.Popen[bytes]:
    if not shutil.which("ffmpeg"):
        sys.exit("error: ffmpeg is not installed")
    # yuv420p needs an even width and height: an odd side gets one more row or column.
    even = ["-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2"]
    quality = [*even, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart"]
    command = ["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps), "-i", "-", *quality, out]
    return subprocess.Popen(command, stdin=subprocess.PIPE)


def render(page: Path, out: str) -> int:
    from framesheet import sources
    from framesheet.render import Session

    facts = facts_of(page)
    size, seconds, fps = tuple(facts["size"]), facts["seconds"], facts["fps"]
    # The page holds one frame every 1/fps and one for the end: the video takes all but that last one.
    count = max(1, facts["frames"] - 1)
    began = time.monotonic()
    with tempfile.TemporaryDirectory() as work:
        resolved = sources.resolve(page, Path(work))
        resolved.url += "#manual"
        ffmpeg = encoder(fps, out)
        assert ffmpeg.stdin is not None
        try:
            with Session(resolved, size=size, clock=False) as session:
                session.load()
                for i in range(count):
                    session.js("t => globalThis.__draw(t)", i / fps)
                    picture = io.BytesIO()
                    session.capture().save(picture, "PNG", compress_level=1)
                    ffmpeg.stdin.write(picture.getvalue())
            ffmpeg.stdin.close()
            code = ffmpeg.wait()
        finally:
            if ffmpeg.poll() is None:
                ffmpeg.kill()
                ffmpeg.wait()
    if code:
        print(f"error: ffmpeg ended with {code}; {out} is not complete", file=sys.stderr)
        return code
    print(f"{out}: {count} frames, {size[0]} x {size[1]}, {seconds} s, rendered in {time.monotonic() - began:.1f} s")
    return 0


parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("page", type=Path)
parser.add_argument("-o", required=True, help="the video to write, for example clip.mp4")
arguments = parser.parse_args()
sys.exit(render(arguments.page.resolve(), arguments.o))
