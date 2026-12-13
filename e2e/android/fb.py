#!/usr/bin/env python3
"""Firebase REST helper for the Android emulator tests (fit-me1, public API key from deploy/web-config.dev.json).

  fb.py signup <email> <password>      -> creates the account, prints uid (state saved in screenshots/.fb.json)
  fb.py profile                        -> writes a complete onboarding profile for that account (Security Rules apply)
  fb.py count <collection>             -> prints how many active records the account has in users/{uid}/<collection>
  fb.py delete                         -> deletes the test account (Auth) at the end
Only the test account's own data is touched, with its own sign-in token, exactly like the app.
"""
import json
import sys
import urllib.request

KEY = json.load(open('deploy/web-config.dev.json'))['VITE_FIREBASE_API_KEY']
PROJECT = 'fit-me1'
STATE = 'screenshots/.fb.json'
FS = f'https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)/documents'


def call(url, body=None, token=None, method=None):
    req = urllib.request.Request(url, data=None if body is None else json.dumps(body).encode(), method=method or ('POST' if body is not None else 'GET'))
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b'{}')


def val(v):
    if v is None:
        return {'nullValue': None}
    if isinstance(v, bool):
        return {'booleanValue': v}
    if isinstance(v, int):
        return {'integerValue': str(v)}
    if isinstance(v, float):
        return {'doubleValue': v}
    if isinstance(v, str):
        return {'stringValue': v}
    if isinstance(v, list):
        return {'arrayValue': {'values': [val(x) for x in v]}}
    return {'mapValue': {'fields': {k: val(x) for k, x in v.items()}}}


def state():
    return json.load(open(STATE))


cmd = sys.argv[1]
if cmd == 'signup':
    r = call(f'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key={KEY}', {'email': sys.argv[2], 'password': sys.argv[3], 'returnSecureToken': True})
    json.dump({'uid': r['localId'], 'token': r['idToken'], 'email': sys.argv[2], 'password': sys.argv[3]}, open(STATE, 'w'))
    print(r['localId'])
elif cmd == 'profile':
    s = state()
    p = {
        'uid': s['uid'], 'name': 'QA Android', 'birthYear': 1994, 'birthDate': '1994-02-15', 'sex': 'male', 'heightCm': 175, 'weightKg': 78, 'targetWeightKg': 72,
        'activity': 'moderate', 'goal': 'lose', 'goals': ['lose'], 'primaryGoal': 'lose', 'dietType': 'vegetarian', 'allergies': [], 'equipment': 'home_basic', 'experience': 'beginner',
        'workStartMinutes': 540, 'workEndMinutes': 1080, 'sleepStartMinutes': 1350, 'wakeMinutes': 390, 'country': 'IN', 'language': 'en', 'currency': 'INR', 'units': 'metric',
        'timezone': 'Asia/Kolkata', 'weekStart': 1, 'coach': 'jaya', 'waterTargetMl': 2700, 'stepTarget': 8000,
        'targets': {'bmi': 25.5, 'bmr': 1724, 'tdee': 2672, 'calories': 2172, 'proteinG': 125, 'fatG': 66, 'carbsG': 268, 'fiberG': 30, 'waterMl': 2730},
    }
    call(f"{FS}/users/{s['uid']}", {'fields': {k: val(v) for k, v in p.items()}}, s['token'], 'PATCH')
    print('profile written')
elif cmd == 'remind-soon':
    # Water reminder in 3 minutes (account time zone), no quiet hours, so the test sees a real reminder fire.
    # The app moves the account to the phone's time zone when they differ (Dec 2026), so read the zone it has now.
    import datetime
    from zoneinfo import ZoneInfo
    s = state()
    tz = call(f"{FS}/users/{s['uid']}", token=s['token']).get('fields', {}).get('timezone', {}).get('stringValue') or 'Asia/Kolkata'
    now = datetime.datetime.now(ZoneInfo(tz))
    m = (now.hour * 60 + now.minute + 3) % 1440
    body = {'reminders': {'water': {'on': True, 'everyMin': 480, 'from': m, 'to': (m + 10) % 1440}, 'quietStart': 0, 'quietEnd': 0, 'enabled': True}}
    call(f"{FS}/users/{s['uid']}/settings/notifications?updateMask.fieldPaths=reminders", {'fields': {k: val(v) for k, v in body.items()}}, s['token'], 'PATCH')
    print(f'water reminder at {m // 60:02d}:{m % 60:02d} ({tz})')
elif cmd == 'count':
    s = state()
    r = call(f"{FS}/users/{s['uid']}/{sys.argv[2]}?pageSize=300", token=s['token'])
    docs = [d for d in r.get('documents', []) if d['fields'].get('status', {}).get('stringValue') != 'deleted']
    print(len(docs))
elif cmd == 'delete':
    # Deleting needs a recent sign-in (the test outlasts the first one): sign in again, then delete the account.
    s = state()
    t = call(f'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={KEY}', {'email': s['email'], 'password': s['password'], 'returnSecureToken': True})
    call(f'https://identitytoolkit.googleapis.com/v1/accounts:delete?key={KEY}', {'idToken': t['idToken']})
    print('deleted')
