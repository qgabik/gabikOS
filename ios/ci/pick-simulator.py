"""Print the UDID of an iPhone simulator available on this runner.

Runner images change their simulator line-up between releases, so the device
is chosen from what is actually installed rather than named.
Usage:  xcrun simctl list devices available -j | python3 ios/ci/pick-simulator.py
"""
import json
import sys

devices = json.load(sys.stdin)["devices"]
for runtime in sorted(devices, reverse=True):          # newest iOS first
    for dev in devices[runtime]:
        if dev.get("isAvailable") and "iPhone" in dev.get("name", ""):
            print(dev["udid"])
            sys.exit(0)
sys.exit("no iPhone simulator is installed on this runner")
