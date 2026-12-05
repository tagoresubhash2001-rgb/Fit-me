#!/usr/bin/env python3
"""Removes keys from the translated app locales that no longer exist in en.json, or whose {{placeholders}} changed
(a stale translation is worse than the English fallback). Run after changing en.json; the locale tests check it."""
import glob, json, re

en = json.load(open('src/locales/en.json'))
ph = lambda s: sorted(set(re.findall(r'{{\s*(\w+)\s*}}', s)))

def ref_for(ref, k):
    if k in ref:
        return ref[k]
    base = k.rsplit('_', 1)[0]
    return ref.get(base + '_other', ref.get(base))

def prune(x, ref):
    out = {}
    for k, v in x.items():
        r = ref_for(ref, k)
        if r is None:
            continue
        if isinstance(v, dict):
            if isinstance(r, dict):
                out[k] = prune(v, r)
        elif isinstance(r, str) and ph(r) == ph(v):
            out[k] = v
    return out

for f in sorted(glob.glob('src/locales/*.json')):
    if f.endswith(('/en.json', 'admin.en.json', 'site.en.json')):
        continue
    d = json.load(open(f))
    json.dump(prune(d, en), open(f, 'w'), ensure_ascii=False, indent=2)
    open(f, 'a').write('\n')
