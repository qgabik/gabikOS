"""Fail if the screenshot of the launched app is effectively blank.

An app that crashed on launch, or whose bundle has no web app in it, leaves
a flat rectangle. A drawn screen has hundreds of distinct colours in it.
Usage:  python3 ios/ci/check-screenshot.py ios/launched.png
"""
import sys

from PIL import Image

path = sys.argv[1]
im = Image.open(path).convert("RGB")
im.thumbnail((400, 400))
colours = set(im.convert("RGB").getcolors(maxcolors=1 << 24) or [])
print(f"{path}: {im.size[0]}x{im.size[1]}, {len(colours)} distinct colours")
if len(colours) < 200:
    sys.exit("the screen is nearly blank — the app did not draw")
print("the app drew something")
