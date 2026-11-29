#!/usr/bin/env python3
"""Tiny adb + uiautomator helper for the Android release smoke test (run inside the emulator job).

  ui.py dump                      -> prints visible texts
  ui.py has "<text>"              -> exit 0 when some node's text/content-desc contains it
  ui.py tap "<text>"              -> taps the centre of the first node containing it
  ui.py tapx "<text>" [n]         -> taps the n-th node (0-based, -1 = last) whose label is exactly the text
  ui.py type "<text>"             -> types into the focused field
  ui.py shot <name>               -> saves screenshots/<name>.png
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET


def adb(*args, capture=True):
    return subprocess.run(['adb', *args], capture_output=capture, text=not args[0] == 'exec-out', check=False)


def nodes():
    for _ in range(3):
        adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
        r = adb('shell', 'cat', '/sdcard/ui.xml')
        if r.stdout and r.stdout.strip().startswith('<?xml'):
            try:
                root = ET.fromstring(r.stdout.strip())
                return list(root.iter('node'))
            except ET.ParseError:
                pass
        time.sleep(1)
    return []


def label(n):
    return f"{n.get('text') or ''} {n.get('content-desc') or ''}".strip()


def find(text):
    for n in nodes():
        if text.lower() in label(n).lower():
            return n
    return None


def main():
    cmd, arg = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else '')
    if cmd == 'dump':
        print('\n'.join(sorted({label(n) for n in nodes() if label(n)})))
    elif cmd == 'has':
        sys.exit(0 if find(arg) is not None else 1)
    elif cmd == 'tap':
        n = find(arg)
        if n is None:
            print(f'not found: {arg}', file=sys.stderr)
            sys.exit(1)
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
        adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
    elif cmd == 'tapx':
        idx = int(sys.argv[3]) if len(sys.argv) > 3 else 0
        hits = [n for n in nodes() if label(n).lower() == arg.lower()]
        if not hits or idx >= len(hits) or idx < -len(hits):
            print(f'not found: {arg} [{idx}] ({len(hits)} exact matches)', file=sys.stderr)
            sys.exit(1)
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', hits[idx].get('bounds')))
        adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
    elif cmd == 'field':
        # Tap the N-th text box (0-based) on screen, then type the given text and close the keyboard.
        idx, text = int(arg), sys.argv[3]
        boxes = [n for n in nodes() if n.get('class') == 'android.widget.EditText']
        if idx >= len(boxes):
            print(f'only {len(boxes)} text boxes', file=sys.stderr)
            sys.exit(1)
        x1, y1, x2, y2 = map(int, re.findall(r'\d+', boxes[idx].get('bounds')))
        adb('shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2))
        time.sleep(0.8)
        adb('shell', 'input', 'text', text.replace(' ', '%s'))
        time.sleep(0.5)
        adb('shell', 'input', 'keyevent', '111')
        time.sleep(0.5)
    elif cmd == 'type':
        adb('shell', 'input', 'text', arg.replace(' ', '%s'))
    elif cmd == 'shot':
        png = subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True, check=False).stdout
        open(f'screenshots/{arg}.png', 'wb').write(png)


main()
