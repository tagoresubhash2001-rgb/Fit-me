# FitMe yoga catalogue (Phase 4, version 2.6.0)

Source of truth: `src/domain/yoga.ts` (structure, timings, safety flags) and `src/locales/en.json` under `yoga`
(every English text: names, how-to steps, breathing, safety, guided meditation lines). This table is generated
from those files.

## Safety approach

- FitMe gives general wellness guidance. It does not diagnose, treat or replace a teacher or doctor. A disclaimer is
  shown on the Yoga screen and in the player.
- **Yoga safety check** (private, `users/{uid}/settings/yogaSafety`, owner-only rules): pregnancy, high blood pressure,
  heart condition, back, knee or neck problems, glaucoma / eye pressure, surgery in the last 6 months, hernia,
  epilepsy, poor balance. Used only to filter suggestions and show warnings.
- **Never suggested automatically**: advanced sessions and anything with a caution item (kapalabhati) for beginners or
  for anyone who answered the safety check; any session containing an item that lists one of the user's answers.
- **Before starting** a caution session, or one that matches the user's answers, a warning is shown and the start
  button reads "I understand, start".
- Breath retention (kumbhaka) is **not** included. Alternate-nostril breathing is taught without holding the breath.
- Telugu, Hindi and other local names: NOT STARTED. Only names verified by a qualified native speaker will be added
  (Phase 8 translation step). Sanskrit names are shown as transliterated proper names.
- Pictures / videos: none yet. Only licensed or own media may be added.

## Items (asanas, breathing, meditation)

| ID | Sanskrit | English | Type | Level | Hold | Caution | Skip or ask a doctor first if |
|---|---|---|---|---|---|---|---|
| tadasana | Tadasana | Mountain pose | asana | beginner | 30 s |  | - |
| vrikshasana | Vrikshasana | Tree pose | asana | beginner | 30 s each side |  | Poor balance or falls |
| trikonasana | Trikonasana | Triangle pose | asana | beginner | 30 s each side |  | Neck problem, Poor balance or falls |
| bhujangasana | Bhujangasana | Cobra pose | asana | beginner | 20 s |  | Pregnancy, Back or spine problem, Hernia, Surgery in the last 6 months |
| adho-mukha-svanasana | Adho Mukha Svanasana | Downward-facing dog | asana | beginner | 30 s |  | High blood pressure, Glaucoma or eye pressure problem, Pregnancy |
| virabhadrasana-1 | Virabhadrasana I | Warrior I | asana | intermediate | 30 s each side |  | High blood pressure, Heart condition, Knee problem |
| virabhadrasana-2 | Virabhadrasana II | Warrior II | asana | beginner | 30 s each side |  | Knee problem |
| setu-bandhasana | Setu Bandhasana | Bridge pose | asana | beginner | 30 s |  | Neck problem, Pregnancy, Surgery in the last 6 months |
| balasana | Balasana | Child pose | asana | beginner | 60 s |  | Knee problem, Pregnancy |
| vajrasana | Vajrasana | Thunderbolt pose | asana | beginner | 60 s |  | Knee problem |
| sukhasana | Sukhasana | Easy seated pose | asana | beginner | 60 s |  | - |
| pawanmuktasana | Pawanmuktasana | Knees-to-chest pose | asana | beginner | 30 s |  | Pregnancy, Hernia, Surgery in the last 6 months, Back or spine problem |
| shavasana | Shavasana | Corpse pose (rest) | asana | beginner | 180 s |  | - |
| marjariasana | Marjariasana-Bitilasana | Cat-cow | asana | beginner | 40 s |  | Knee problem |
| paschimottanasana | Paschimottanasana | Seated forward bend | asana | intermediate | 40 s |  | Back or spine problem, Pregnancy, Hernia |
| pranamasana | Pranamasana | Prayer pose | asana | beginner | 6 s |  | - |
| hasta-uttanasana | Hasta Uttanasana | Raised arms pose | asana | beginner | 6 s |  | Back or spine problem, Poor balance or falls |
| padahastasana | Padahastasana | Standing forward bend | asana | beginner | 6 s |  | Back or spine problem, High blood pressure, Glaucoma or eye pressure problem, Pregnancy |
| ashwa-sanchalanasana | Ashwa Sanchalanasana | Low lunge | asana | beginner | 6 s each side |  | Knee problem |
| phalakasana | Phalakasana | Plank | asana | intermediate | 6 s |  | Pregnancy, Surgery in the last 6 months |
| ashtanga-namaskara | Ashtanga Namaskara | Eight-point salute | asana | intermediate | 6 s |  | Pregnancy, Surgery in the last 6 months, Back or spine problem |
| chair-cat-cow | - | Seated cat-cow | asana | beginner | 40 s |  | - |
| chair-side-stretch | - | Seated side stretch | asana | beginner | 20 s each side |  | - |
| chair-twist | - | Seated twist | asana | beginner | 20 s each side |  | Back or spine problem, Pregnancy |
| chair-forward-bend | - | Seated forward bend | asana | beginner | 30 s |  | High blood pressure, Glaucoma or eye pressure problem, Back or spine problem |
| deep-breathing | Dirgha Pranayama | Deep breathing | breathing | beginner | 120 s |  | - |
| anulom-vilom | Anulom Vilom | Alternate-nostril breathing | breathing | beginner | 180 s |  | - |
| bhramari | Bhramari | Humming bee breath | breathing | beginner | 120 s |  | - |
| kapalabhati | Kapalabhati | Skull-shining breath (advanced) | breathing | advanced | 60 s | yes | Pregnancy, High blood pressure, Heart condition, Hernia, Epilepsy, Surgery in the last 6 months, Glaucoma or eye pressure problem |
| breath-awareness | - | Breath awareness meditation | meditation | beginner | 600 s |  | - |
| body-scan | - | Body scan meditation | meditation | beginner | 600 s |  | - |

MET values (calorie estimates only, labelled Estimated): poses 2.5 (Compendium: hatha yoga), warrior poses 3.0,
breathing 1.3, kapalabhati 2.0, meditation 1.0, rest pose 1.3.

## Sessions

| ID | Name | Level | Categories | Length | Steps | Warning |
|---|---|---|---|---|---|---|
| beginner-basics | Beginner basics | beginner | beginner | 7 min | 8 |  |
| morning-energiser | Morning energiser | beginner | morning, beginner | 5 min | 9 |  |
| evening-unwind | Evening unwind | beginner | evening, relaxation | 8 min | 6 |  |
| surya-namaskar-3 | Sun salutation, 3 rounds | intermediate | morning, weight, intermediate | 5 min | 37 |  |
| weight-flow | Active flow | intermediate | weight, intermediate | 12 min | 32 |  |
| flexibility | Flexibility | intermediate | flexibility, intermediate | 7 min | 8 |  |
| advanced-flow | Advanced flow | advanced | advanced | 19 min | 67 | yes |
| relaxation | Deep relaxation | beginner | relaxation, evening | 9 min | 4 |  |
| breathing-basics | Breathing basics | beginner | breathing, beginner | 8 min | 4 |  |
| breathing-advanced | Advanced breathing | advanced | breathing, advanced | 6 min | 4 | yes |
| meditation-breath | Breath meditation | beginner | meditation | 11 min | 2 |  |
| meditation-body-scan | Body scan | beginner | meditation, relaxation, evening | 10 min | 1 |  |
| chair-yoga | Chair yoga | beginner | chair, senior | 5 min | 7 |  |
| senior-gentle | Gentle yoga for seniors | beginner | senior, beginner | 8 min | 7 |  |


Surya Namaskar round (12 positions): Pranamasana, Hasta Uttanasana, Padahastasana, Ashwa Sanchalanasana (right leg
back), Phalakasana, Ashtanga Namaskara, Bhujangasana, Adho Mukha Svanasana, Ashwa Sanchalanasana (left leg forward),
Padahastasana, Hasta Uttanasana, Pranamasana.

## How a session runs

- The timer engine's `sequence` mode (`src/domain/timer.ts`): steps of different lengths, rest between steps, a
  10-second get-ready. State comes from timestamps, so the session keeps its place after a reload or restart.
- Voice guidance (text-to-speech in the app language where the device has a voice): pose name and side at each
  start, the breathing cue, "rest, next ..." and the guided lines of breathing and meditation practices.
- A finished session (at least 1 minute) is saved as a workout with `category: yoga` and a `yoga` summary
  (session id, steps done, practice seconds). Calories are an estimate (MET x weight x time).
- Custom routines: `users/{uid}/yogaRoutines/{id}` (owner-only rules, standard record fields), 1-60 steps,
  5 s to 30 min each, 0-120 s rest.

## Expert review

The texts were written from standard teaching guidance (common contraindications for each pose). Status:
IMPLEMENTED, awaiting review by a certified yoga teacher before marketing claims are made.
