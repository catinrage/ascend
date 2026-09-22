# Ascend

**Personal bodybuilding, strength, weight-loss and workout tracking PWA**

## Delivery rules

- Keep the application in dark theme by default. The interface should use semantic shadcn-svelte tokens with the dark theme applied at the application root; light mode is not part of the initial release.
- Use shadcn-svelte source components for shared UI primitives. Compose application-specific workout controls from those primitives rather than creating a parallel component library.
- Docker is the deployment unit. The production image must run the SvelteKit Node server, migrate SQLite on startup, and persist the SQLite database through a mounted `/data` volume.
- Database migration is a startup prerequisite. Never catch and continue after a migration failure: fail startup with the original error so an incomplete schema cannot masquerade as an authentication failure.
- Brand assets live in `static/brand/`: `ascend-logo.png` is the transparent in-app mark and `ascend-icon.png` is the PWA install icon. Use the icon for favicon and manifest references rather than duplicating or recoloring it.
- Commit each completed, verified slice before beginning the next one. Commit messages must follow Conventional Commits (for example `feat(ui): add mobile training shell` or `fix(auth): rate limit PIN failures`).
- The initial release has no authentication or PIN lock. Open directly into the training workspace; do not add session checks, lock screens, PIN controls, or default credentials.

Ascend should not try to be a social fitness platform, a marketplace, or a general-purpose gym app. It is your personal training system.

Its primary job is:

> Open Ascend → immediately know what today's workout is → perform it → record exactly what happened → use that history to guide the next workout.

Everything else — bodyweight, goals, food, analytics, timers — should support that loop.

---

# 1. Core product principles

Ascend should be:

### Plan-first

Your coach creates your training plans.

Ascend stores them faithfully.

For example:

```text
Month 1
4 days/week

Day 1
Back + Biceps

Day 2
Chest + Triceps

Day 3
Shoulders

Day 4
Legs + Chest
```

When Month 2 arrives, Month 1 is archived rather than overwritten.

Your historical workout sessions continue pointing at the exact plan that created them.

---

### Session-focused

During a gym session, Ascend should remove everything unnecessary.

You should mostly see:

```text
Lat Pulldown

Target
4 × 10–12

Last workout
60 × 12
60 × 11
60 × 10
55 × 12

Today
Set 1    62.5 kg    12
Set 2    62.5 kg    11
Set 3    62.5 kg    _
Set 4    _           _

Rest 01:17
```

Large controls.

Minimal navigation.

Easy to use with one hand.

---

### History-preserving

Never overwrite historical facts.

If you later change:

- an exercise name
- a bar's weight
- a machine
- a training plan
- your target reps
- your rest interval

old workout sessions must still show exactly what was true when they happened.

Use snapshots extensively for historical data.

---

### Offline-tolerant

The primary database is SQLite on the SvelteKit server.

However, an active gym session should also be stored locally in the PWA.

If reception dies halfway through your workout:

```text
Set 1 ✓
Set 2 ✓
Set 3 ✓
internet dies
Set 4 ✓
next exercise ✓
...
internet returns
↓
Ascend synchronizes
```

You should never lose workout data because the network disappeared.

---

# 2. Main application navigation

For mobile, use a fixed bottom navigation.

```text
Today
Train
Progress
Body
More
```

I would avoid putting seven or eight tabs along the bottom.

## Today

The home/dashboard.

## Train

Plans, active workout and workout history.

## Progress

Exercise progress, PRs and analytics.

## Body

Bodyweight, measurements and body goals.

## More

Nutrition, exercises, equipment, timers, goals, calendar, settings, backups.

During an active workout, navigation changes into a dedicated workout layout.

---

# 3. PIN lock

There is no account system.

There is one application owner.

Default PIN:

```text
1234
```

On first use, Ascend should encourage changing it.

## PIN screen

```text
ASCEND

● ● ○ ○

1  2  3
4  5  6
7  8  9
   0

Unlock
```

Features:

- exactly four digits
- default `1234`
- configurable under Settings
- never store the PIN itself in plaintext
- hash it server-side
- rate-limit failed attempts
- optional biometric/WebAuthn support can come much later
- configurable auto-lock period

Suggested lock settings:

```text
Lock immediately when app closes
Lock after 5 minutes
Lock after 15 minutes
Lock after 1 hour
Only lock after browser restart
```

Because four digits only gives 10,000 combinations, the PIN should be considered a convenient privacy lock rather than high-security authentication.

For server protection, successful PIN verification should create an HttpOnly session cookie.

Every protected remote function must verify that session.

Do not rely only on hiding protected pages in the frontend.

---

# 4. Today screen

The most important page in Ascend.

Opening the app after unlocking should show something like:

```text
Good afternoon

Tuesday · September 22

MONTH 1
DAY 3 OF 4

Shoulders + Rear Delts

9 exercises
Estimated 65 min

Last trained:
7 days ago

[ START WORKOUT ]
```

Below it:

```text
BODY WEIGHT

82.4 kg
7-day avg 82.8 kg

Goal
78.0 kg

-4.4 kg remaining
```

Then perhaps:

```text
LAST SESSION

Chest + Triceps
Sep 20

1h 18m
21 working sets
8,420 kg volume
```

And:

```text
TODAY'S NUTRITION

1,840 / 2,300 kcal
145 / 180 g protein
```

But workout information remains visually dominant.

---

# 5. Training plan system

A `TrainingPlan` represents one program supplied by your coach.

Example:

```text
Month 1
Start: Sep 1
End: Sep 30

4 workout days
```

A plan has a status:

```text
draft
active
completed
archived
```

Only one normal plan should usually be active.

---

# 6. Training schedule modes

Ascend should support two scheduling styles.

## Weekly schedule

Example:

```text
Saturday  → Day 1
Sunday    → Day 2
Tuesday   → Day 3
Thursday  → Day 4
```

Today can therefore immediately resolve to the appropriate workout.

## Sequential schedule

Ascend simply follows:

```text
Day 1
↓
Day 2
↓
Day 3
↓
Day 4
↓
Day 1
```

This is useful if your actual gym days move around.

If you miss Tuesday, you do not accidentally skip Day 3.

Ascend shows:

```text
Last completed: Day 2
Next: Day 3
```

A plan can choose either strategy.

I would default to **sequential** unless your coach requires particular weekdays.

You can still attach expected weekdays for calendar display.

---

# 7. Plan editor

You need an easy way to enter the plan your coach gives you.

Example:

```text
MONTH 1

Day 1
Back + Biceps

1. Lat Pulldown
   4 × 10–12
   Rest 90 sec

2. H Row
   3 × 12
   Rest 90 sec

3. T-Bar Row
   3 × 8–10
   Rest 120 sec

4. Single-arm Cable Curl
   3 × 12
```

Features:

- create plan
- duplicate previous plan
- archive plan
- reorder workout days
- reorder exercises
- duplicate an exercise
- add notes from coach
- specify working sets
- specify warm-up sets
- rep range
- target weight if coach specifies one
- rest target
- RIR/RPE target
- tempo
- drop set
- superset
- giant set
- AMRAP
- failure instruction
- unilateral exercise
- corrective exercise
- optional exercise alternatives

The editor should allow a simple mode:

```text
4 sets
10–12 reps
```

without forcing you to configure advanced fields.

---

# 8. Planned sets

Do not model an exercise as simply:

```ts
sets: 4;
reps: 12;
```

because future plans may contain:

```text
Set 1  12 reps
Set 2  10 reps
Set 3   8 reps
Set 4   8 reps
```

or:

```text
Warmup   15
Working  10
Working  10
Drop     15
```

Internally, each exercise should therefore have `PlannedSet` records.

When entering:

```text
4 × 10–12
```

Ascend generates four identical planned-set rows automatically.

---

# 9. Exercise library

Every exercise should exist independently of plans.

Example:

```text
Lat Pulldown

Category
Back

Primary muscles
Lats

Secondary
Biceps
Rear delts

Equipment
Cable machine

Default rest
90 sec

Load tracking
Machine stack
```

Fields should include:

- name
- alternative name
- description
- instructions
- personal cues
- primary muscles
- secondary muscles
- equipment category
- load tracking type
- default rest
- default bar where relevant
- notes
- active/archived state

You can later attach images or video references.

---

# 10. Exercise variants

Different machines should optionally be distinguishable.

For example:

```text
Lat Pulldown
  ├ Gym cable machine A
  └ Gym cable machine B
```

A 70 kg stack on one machine may not feel remotely like 70 kg on another.

Ascend therefore should allow an optional equipment/profile association when logging.

Progress comparisons should primarily compare the same exercise/equipment combination.

---

# 11. Equipment library

Have a small personal equipment database.

Examples:

```text
20 kg Olympic Bar
EZ Curl Bar
Smith Machine
Cable Machine A
Cable Machine B
Leg Press
Dumbbells
```

Equipment fields:

```text
name
category
empty/base weight
notes
gym label
active
```

Categories:

```text
barbell
ez_bar
trap_bar
smith
dumbbell
cable
machine_stack
plate_loaded_machine
bodyweight
other
```

---

# 12. Bar tracking

This deserves explicit support because you asked for it.

Create reusable bars:

```text
Olympic Bar
20.0 kg

Short Straight Bar
10.0 kg

EZ Curl Bar
8.5 kg

Smith Machine
7.0 kg effective starting load
```

You configure these yourself because gym equipment varies.

When doing a barbell exercise, the session should know:

```text
Bar:
20 kg Olympic

Plates per side:
20 + 10 + 2.5

Total:
85 kg
```

Calculation:

```text
20 kg bar
+ 32.5 kg left
+ 32.5 kg right
= 85 kg
```

The set stores both:

```text
bar ID
bar weight snapshot
plate configuration
calculated total load
```

If you later edit the bar from 20 kg to 19 kg, your historical session must still say 20 kg.

---

# 13. Plate calculator

Include a built-in plate calculator.

Input:

```text
Target: 87.5 kg
Bar: 20 kg
```

Output:

```text
Per side

20 kg
10 kg
2.5 kg
1.25 kg
```

Also allow selecting which plates your gym actually has:

```text
25
20
15
10
5
2.5
1.25
0.5
```

This becomes extremely useful when progressively increasing loads.

---

# 14. Weight/load tracking modes

Different exercises represent weight differently.

Ascend should support:

```text
barbell
dumbbell_per_hand
machine_stack
plate_loaded_machine
bodyweight
bodyweight_plus_weight
bodyweight_assisted
cable
fixed_weight
other
```

### Barbell

Record:

```text
bar
bar weight
plates
total weight
```

### Dumbbell

Record:

```text
24 kg each hand
```

Do not display it ambiguously as `48 kg`.

Store:

```text
per hand = 24 kg
number of implements = 2
normalized total external load = 48 kg
```

### Machine

Record the weight displayed on the machine.

Optionally record:

```text
seat position
pin position
machine variant
```

### Bodyweight

Examples:

```text
Push-up
Pull-up
Dip
```

Snapshot bodyweight near the workout.

### Weighted bodyweight

Example:

```text
Pull-up
Bodyweight: 82.5 kg
Added: 10 kg
```

### Assisted bodyweight

Example:

```text
Assisted Pull-up
Bodyweight: 82.5 kg
Assistance: 25 kg
```

Keep the original values instead of only storing a calculated number.

---

# 15. Weight storage

Internally store physical weights as integer grams.

Example:

```text
82.5 kg → 82500
2.5 kg  → 2500
```

Benefits:

- no floating-point surprises
- straightforward kg/lb conversion
- exact plate calculations

UI remains kilograms by default.

---

# 16. Starting a workout

Pressing:

```text
START WORKOUT
```

creates a `WorkoutSession`.

Ascend asks optionally:

```text
Arrived at gym
11:08

Bodyweight today
82.4 kg

Energy
4 / 5

Any notes?
```

Then:

```text
START SESSION
```

Store separately:

```text
arrivedAt
startedAt
endedAt
leftAt
```

`arrivedAt` and `leftAt` can be optional.

This means you can later know:

```text
Arrived:       18:06
Workout start: 18:11
Workout end:   19:29
Left gym:      19:36

Workout duration: 1h 18m
Total gym time:   1h 30m
```

---

# 17. Active workout screen

The active workout screen needs to be exceptionally fast.

Header:

```text
DAY 2
Chest + Triceps

00:38:17

Exercise 4 / 8
```

Exercise:

```text
Incline Dumbbell Press

Target
3 × 10–12

Last time
22 kg × 12
22 kg × 11
22 kg × 9
```

Sets:

```text
        WEIGHT     REPS      RIR

1       24 kg      11        2     ✓
2       24 kg      10        1     ✓
3       24 kg      __        __
```

Actions:

```text
+ Add set
Replace exercise
Add note
View history
```

---

# 18. Previous-session comparison

This should be one of Ascend's most important features.

For each exercise show the immediately previous comparable session.

Example:

```text
LAST TIME               TODAY

60 × 12                  62.5 × 12
60 × 11                  62.5 × 11
60 × 10                  62.5 × _
55 × 12                  57.5 × _
```

Optionally indicate improvements:

```text
+2.5 kg
+1 rep
NEW PR
```

Never force automatic progression.

Ascend can suggest, but you decide what weight to use.

---

# 19. Set types

Every performed set can have a type:

```text
warmup
working
backoff
drop
failure
amrap
technique
other
```

Warm-up sets should not count toward normal PR/working-volume analytics.

---

# 20. Information tracked for each set

At minimum:

```text
exercise
exercise variant
set number
set type
weight/load
reps
completed timestamp
```

Optional:

```text
RIR
RPE
left-side reps
right-side reps
tempo
failure
partial reps
notes
bar
bar weight
plates
machine setting
bodyweight snapshot
assistance
added weight
```

Every field that adds friction should be optional.

Your normal logging experience should still be:

```text
62.5
12
✓
```

---

# 21. Rest timer

Completing a working set can automatically start the exercise's configured rest timer.

Example:

```text
REST

01:24
of 02:00

[ +15s ] [ +30s ]
[ Skip ]
```

Quick presets:

```text
30 sec
45 sec
60 sec
90 sec
120 sec
180 sec
300 sec
```

Exercise plans can specify a default.

Example:

```text
Bench Press
Rest: 180 sec

Cable Curl
Rest: 60 sec
```

---

# 22. Timer engine

Do not implement the timer by doing:

```ts
remaining -= 1;
```

every second as the source of truth.

Store:

```ts
startedAt;
durationMs;
endsAt;
pausedAt;
```

Then calculate:

```ts
remaining = endsAt - Date.now();
```

If the browser freezes the page for 40 seconds, the timer remains correct when the app becomes active again.

Timer state should persist locally.

---

# 23. Built-in timer tools

Ascend should have a standalone timer page as well.

Modes:

### Rest timer

Normal countdown.

### Stopwatch

Useful for:

- cardio
- dead hangs
- planks
- stretches
- corrective exercises

### Interval timer

Example:

```text
30 sec work
30 sec rest
× 10
```

Useful if your training later includes circuits or conditioning.

### EMOM-style timer

Optional future feature.

---

# 24. Timer alerts

Support:

- sound
- vibration where supported
- visual flash
- persistent mini timer while browsing other Ascend pages

Example bottom overlay:

```text
REST 00:37     +30
```

During a workout, optionally request a Screen Wake Lock so the phone does not continually turn the screen off. Modern browsers expose the Screen Wake Lock API in secure contexts, though Ascend must still gracefully handle devices that do not support or revoke it.

Do not rely on continuously executing JavaScript in the background for timer correctness.

The absolute `endsAt` timestamp remains authoritative.

---

# 25. Finishing a workout

When pressing:

```text
FINISH WORKOUT
```

show:

```text
CHEST + TRICEPS COMPLETE

1h 17m
8 exercises
23 sets
18 working sets
9,140 kg recorded volume

3 improvements
1 PR
```

Then:

```text
Session notes

Energy afterwards
4 / 5

Workout difficulty
8 / 10
```

Buttons:

```text
Save Workout
Keep Editing
```

---

# 26. Workout session history

History view:

```text
September

22 Sep
Shoulders
1h 03m

20 Sep
Chest + Triceps
1h 18m

18 Sep
Back + Biceps
1h 11m
```

Filters:

```text
plan
workout day
exercise
date
PRs
```

Opening a session shows every recorded set and exact equipment configuration.

---

# 27. Exercise history

Example:

```text
Dumbbell Bench Press

SEP 20
24 × 11
24 × 10
24 × 9

SEP 13
22 × 12
22 × 11
22 × 10

SEP 6
20 × 12
20 × 12
20 × 11
```

Charts:

```text
top weight
best estimated 1RM
working volume
best reps
```

---

# 28. Personal records

PR categories:

```text
heaviest weight
best reps at a particular weight
estimated 1RM
highest session volume
highest working-set volume
```

Example:

```text
Dumbbell Bench Press

Weight PR
30 kg × 6

Rep PR at 26 kg
12 reps

Estimated 1RM
35.1 kg
```

PR calculations should ignore warm-up sets by default.

---

# 29. Progress dashboard

The Progress page should answer:

```text
Am I getting stronger?
Am I losing weight?
Am I training consistently?
What has stalled?
```

Sections:

```text
Strength
Volume
Consistency
Bodyweight
Goals
PRs
```

Charts should allow:

```text
4 weeks
3 months
6 months
1 year
all time
```

---

# 30. Training volume

Track:

```text
sets
working sets
repetitions
external load
volume load
```

Simple volume:

```text
load × reps
```

But never pretend that:

```text
70 kg lat pulldown
```

is physiologically equivalent to:

```text
70 kg barbell row
```

Volume comparison should primarily happen within the same exercise/variant.

---

# 31. Muscle-volume analysis

Each exercise can associate:

```text
primary muscle contribution = 1.0
secondary contribution = 0.5
```

Example:

```text
Bench Press

Chest       1.0
Triceps     0.5
Front delt  0.5
```

Later Ascend can estimate:

```text
THIS WEEK

Chest       15 effective sets
Back        17
Biceps       9
Triceps     11
Side delts  12
Quads       10
```

Make this an analytical feature, not something required to log a workout.

---

# 32. Bodyweight tracking

Body page:

```text
82.4 kg

7-day average
82.7 kg

30-day change
-2.1 kg

Goal
78.0 kg
```

Bodyweight entry:

```text
Weight
82.4 kg

Date/time
Sep 22 · 08:15

Condition
Morning / fasted

Notes
optional
```

Allow multiple measurements in one day.

---

# 33. Weight trend

Raw bodyweight fluctuates heavily day to day.

Show both:

```text
Daily weight
7-day rolling average
```

Make the trend line visually more prominent than individual noise.

---

# 34. Body measurements

Optional measurements:

```text
waist
chest
neck
left arm
right arm
left thigh
right thigh
hips
calf
shoulders
```

Allow arbitrary custom measurements as well.

Store measurements internally as millimetres.

---

# 35. Progress photos

Later feature.

Store:

```text
date
bodyweight
front
side
back
notes
```

Allow side-by-side comparison.

Because photos can increase backup size substantially, keep this separate from the first release.

---

# 36. Goals

Goals need first-class support.

Goal types:

```text
bodyweight
body measurement
exercise weight
exercise reps
estimated 1RM
weekly workouts
training consistency
calorie target
protein target
custom
```

Example:

```text
GOAL

Bodyweight
82.4 → 78.0 kg

Target date
Dec 15

Progress
57%
```

Strength example:

```text
Dumbbell Bench Press

Current
26 × 10

Goal
30 × 10
```

---

# 37. Body-composition phases

Useful eventually:

```text
Cut
Maintenance
Bulk
Recomp
```

Example:

```text
Current Phase
CUT

Start
86.2 kg

Current
82.4 kg

Target
78 kg
```

This groups bodyweight and nutrition history into meaningful periods.

---

# 38. Nutrition

Nutrition should exist, but I would not let it delay the workout system.

Initially track:

```text
calories
protein
carbs
fat
water
```

Daily view:

```text
CALORIES
1840 / 2300

PROTEIN
145 / 180 g

CARBS
182 / 250 g

FAT
61 / 70 g
```

---

# 39. Food library

Since this is only for you, there is no need to build a global MyFitnessPal database.

Create your own common foods:

```text
Chicken Breast

Per 100 g

165 kcal
31 g protein
0 g carbs
3.6 g fat
```

Then:

```text
Amount: 220 g
```

Ascend calculates totals.

---

# 40. Quick nutrition entry

You should also be able to skip creating a food.

Example:

```text
Quick Add

Calories  420
Protein    35
Carbs      42
Fat        12
```

Useful when you know the nutritional values but do not care about recording the exact food.

---

# 41. Saved meals

Examples:

```text
Breakfast
Chicken + Rice
Post-workout Shake
Usual Dinner
```

One tap adds all contained foods.

---

# 42. Calendar

Calendar entries can show:

```text
● workout
● bodyweight
● nutrition complete
● PR
```

Selecting a day:

```text
September 22

Workout
Shoulders

Bodyweight
82.4 kg

Calories
2,270 kcal

Protein
183 g
```

---

# 43. Notes

Allow notes at several levels:

```text
plan
workout day
planned exercise
exercise
session
session exercise
individual set
bodyweight entry
goal
```

Examples:

```text
"Shoulder felt slightly uncomfortable."

"Use seat position 4."

"Coach told me to keep elbows closer."

"EZ bar here is 8.5kg."
```

---

# 44. SQLite database conventions

Use:

```text
TEXT UUID primary keys
INTEGER timestamps
INTEGER grams
INTEGER millimetres
INTEGER booleans
TEXT enums
TEXT JSON where appropriate
```

Use client-generated UUIDs:

```ts
crypto.randomUUID();
```

This makes offline synchronization much easier.

Use integer Unix epoch milliseconds for timestamps.

Display dates according to the user's configured timezone.

---

# 45. Main database tables

## Application

### `app_settings`

Singleton row.

```text
id
pinHash
weightUnit
measurementUnit
timezone
theme
autoLockMinutes
autoStartRestTimer
timerSound
timerVibration
wakeLockDuringWorkout
defaultRestSeconds
createdAt
updatedAt
```

---

## Training plans

### `training_plans`

```text
id
name
description
status
scheduleMode
startsAt
endsAt
coachNotes
createdAt
updatedAt
```

### `training_plan_days`

```text
id
planId
name
position
description
notes
```

Example:

```text
Day 1
Back + Biceps
```

### `planned_exercises`

```text
id
planDayId
exerciseId
exerciseVariantId
position
restSeconds
notes
supersetGroup
targetRir
targetRpe
```

### `planned_sets`

```text
id
plannedExerciseId
position
type
minReps
maxReps
targetWeightG
targetDurationSeconds
rir
rpe
notes
```

### `plan_schedule_slots`

```text
id
planId
planDayId
weekday
position
```

### `plan_schedule_overrides`

For skipped/moved workouts.

```text
id
planId
originalDate
newDate
planDayId
status
notes
```

---

# 46. Exercise database

### `exercises`

```text
id
name
alternativeName
description
loadType
defaultRestSeconds
defaultEquipmentId
defaultBarId
notes
active
createdAt
updatedAt
```

### `exercise_variants`

```text
id
exerciseId
name
equipmentId
notes
```

### `muscles`

```text
id
name
```

### `exercise_muscles`

```text
exerciseId
muscleId
role
contribution
```

Role:

```text
primary
secondary
stabilizer
```

---

# 47. Equipment tables

### `equipment`

```text
id
name
type
baseWeightG
notes
active
```

### `bars`

You could technically represent bars as equipment, but I would expose a dedicated domain abstraction.

```text
id
equipmentId
name
weightG
notes
active
```

### `plate_inventory`

```text
id
weightG
availableCount
active
```

Used by the plate calculator.

---

# 48. Workout tables

### `workout_sessions`

```text
id
trainingPlanId
trainingPlanDayId
scheduledDate

arrivedAt
startedAt
endedAt
leftAt

bodyWeightG

energyBefore
energyAfter
difficulty

notes
status

createdAt
updatedAt
```

Statuses:

```text
active
completed
abandoned
```

---

### `workout_session_exercises`

```text
id
sessionId

plannedExerciseId
exerciseId
exerciseVariantId

position

startedAt
endedAt

substitutedForExerciseId

notes
```

---

### `workout_sets`

This is one of the most important tables.

```text
id
sessionExerciseId
plannedSetId

position
type
status

reps
repsLeft
repsRight

loadType
displayWeightG
normalizedExternalWeightG

barId
barWeightGSnapshot

bodyWeightGSnapshot
addedWeightG
assistanceWeightG

equipmentId
equipmentNameSnapshot

plateConfigurationJson

rir
rpeX10

isFailure
partialReps

targetRestSeconds

startedAt
completedAt

notes

createdAt
updatedAt
```

`displayWeightG` represents the number you actually entered.

Example:

```text
Dumbbell Curl
20 kg per hand
```

Keep `20 kg` as the displayed value.

`normalizedExternalWeightG` may be `40 kg` for calculations involving two dumbbells.

Never replace the originally entered value.

---

# 49. Load-details snapshot

For unusual load types, also keep structured JSON.

Example:

```json
{
	"type": "barbell",
	"barWeightG": 20000,
	"platesPerSide": [20000, 10000, 2500],
	"totalWeightG": 85000
}
```

Or:

```json
{
	"type": "machine",
	"displayWeightG": 70000,
	"seatPosition": "4",
	"machine": "Cable Station A"
}
```

Validate this JSON with Zod before storing it.

---

# 50. Body database

### `body_weight_entries`

```text
id
measuredAt
weightG
condition
notes
```

### `body_measurements`

```text
id
measuredAt
type
valueMm
notes
```

### `progress_photos`

Later:

```text
id
capturedAt
type
filePath
bodyWeightG
notes
```

---

# 51. Goals database

### `goals`

```text
id
type
name

exerciseId
measurementType

startValue
targetValue
unit

startsAt
targetAt
completedAt

status
notes
```

Status:

```text
active
completed
paused
cancelled
```

Avoid constantly rewriting `currentValue`.

Whenever practical, derive it from real data.

---

# 52. Nutrition database

### `foods`

```text
id
name
brand
servingDescription

kcalPer100g
proteinPer100gX10
carbsPer100gX10
fatPer100gX10

notes
```

### `nutrition_entries`

```text
id
consumedAt
foodId

amountG

calories
proteinX10
carbsX10
fatX10

meal
notes
```

Store calculated macro snapshots so editing a food later does not rewrite historical intake.

### `nutrition_targets`

```text
id
startsAt
endsAt

calories
proteinX10
carbsX10
fatX10
```

---

# 53. Do not store unnecessary derived data

Do not store things like:

```text
lastWeightUsed
currentPR
sevenDayAverage
totalWorkoutVolume
```

as authoritative fields initially.

Calculate them from source records.

Otherwise sooner or later they become inconsistent.

If performance ever becomes an issue, add materialized/cache tables later.

For a single user on SQLite, it is unlikely to be necessary early.

---

# 54. SQLite configuration

Use foreign keys.

Enable WAL mode.

Use transactions around multi-record operations such as:

```text
create session
finish session
duplicate plan
import backup
delete plan
```

The database layer should ensure that deleting an object cannot leave broken references.

Prefer archiving exercises/plans that have historical references instead of deleting them.

---

# 55. Application architecture

Use three main layers.

```text
UI
↓
Remote function
↓
Domain/service
↓
Repository/Drizzle
↓
SQLite
```

Do not write Drizzle queries directly inside Svelte components.

Do not put complicated business rules directly inside `.remote.ts` functions.

---

# 56. SvelteKit remote-function architecture

Use remote functions heavily, as requested.

Current SvelteKit remote functions run on the server and expose `query`, `form`, `command`, and `prerender`; input can be validated with Standard Schema libraries such as Zod.

Use them like this:

### `query`

Reads.

```text
getToday
getActivePlan
getWorkoutSession
getExerciseHistory
getBodyWeightTrend
getGoals
getNutritionDay
```

### `form`

Traditional edit screens.

```text
createPlan
editPlan
editExercise
editSettings
changePin
createGoal
createFood
```

### `command`

Fast imperative workout interactions.

```text
startWorkout
completeSet
editSet
addSet
replaceExercise
finishWorkout
logBodyWeight
```

Commands are particularly appropriate for workout interactions because they are not tied to a form element. SvelteKit also supports refreshing relevant queries as part of the same mutation flow.

---

# 57. Remote function organization

Keep remote files near the feature.

Example:

```text
src/lib/features/workouts/workouts.remote.ts
src/lib/features/plans/plans.remote.ts
src/lib/features/body/body.remote.ts
src/lib/features/goals/goals.remote.ts
src/lib/features/nutrition/nutrition.remote.ts
```

But put actual database/business logic under:

```text
src/lib/server/
```

For example:

```text
workouts.remote.ts
    ↓
$lib/server/workouts/service.ts
    ↓
$lib/server/workouts/repository.ts
```

This matters because remote functions are currently experimental.

If their API changes, most of Ascend remains untouched.

---

# 58. Zod

Every remote function receiving client-controlled data must validate it.

Examples:

```ts
const WeightSchema = z.number().int().nonnegative();

const CompleteSetSchema = z.object({
	sessionId: z.uuid(),
	setId: z.uuid(),
	reps: z.number().int().min(0).max(1000),
	weightG: z.number().int().min(0),
	rir: z.number().int().min(0).max(10).optional()
});
```

Create reusable schemas for:

```text
UUID
timestamp
weight
PIN
rep range
RIR
RPE
load configuration
exercise
plan
performed set
goal
nutrition entry
```

Use the same schemas when validating IndexedDB/offline data.

---

# 59. Async Svelte

Enable:

```js
compilerOptions.experimental.async;
```

Use component-level asynchronous rendering for server data.

Conceptually:

```svelte
<script lang="ts">
	import { getToday } from './today.remote';

	const today = $derived(await getToday());
</script>
```

Wrap async sections in `<svelte:boundary>` so loading and error states are localized.

Svelte's current async support allows `await` at component script level, in `$derived(...)`, and in markup; it can also coordinate concurrent asynchronous UI work.

Lazy-load heavier parts such as:

```text
charts
calendar
progress-photo viewer
nutrition analytics
```

rather than putting them into the initial workout bundle.

---

# 60. Tailwind CSS 4 rules

Ascend should have essentially no handcrafted CSS.

`src/app.css`:

```css
@import 'tailwindcss';
```

That's it unless Tailwind itself requires framework integration.

Do not use:

```text
<style>
custom selectors
@apply
CSS modules
SCSS
component styles
```

Build everything with utilities.

Example:

```svelte
<button
	class="flex h-14 w-full items-center justify-center rounded-2xl bg-zinc-100 text-lg font-semibold text-zinc-950 active:scale-[0.98]"
>
	Complete Set
</button>
```

Use arbitrary Tailwind values when necessary:

```text
pb-[env(safe-area-inset-bottom)]
```

for installed-phone safe areas.

---

# 61. Visual direction

I would make Ascend primarily dark.

Something like:

```text
Background: zinc-950
Cards: zinc-900
Borders: zinc-800
Text: zinc-100
Secondary text: zinc-400
Accent: emerald / lime / cyan
```

Avoid lots of decorative gradients.

The workout UI should feel more like a high-quality instrument panel than a social fitness app.

Typography hierarchy should emphasize numbers:

```text
62.5 kg
12 reps
01:28 rest
82.4 kg bodyweight
```

---

# 62. Mobile-first interaction rules

Minimum comfortable touch targets.

Avoid tiny `+` and `-` controls.

Weight editor could have:

```text
[-2.5] [-1]   62.5 kg   [+1] [+2.5]
```

Rep editor:

```text
[-]    12    [+]
```

Tapping the number opens the numeric keyboard for direct entry.

Remember the last values so entering subsequent sets is fast.

Example:

```text
Set 1
62.5 × 12

Set 2 automatically starts with:
62.5 × 12
```

and you only change the field that differs.

---

# 63. Local active-session state

The active workout needs a client-side session controller.

Use a `.svelte.ts` class built around runes.

Conceptually:

```text
WorkoutSessionState

session
currentExercise
sets
timer
offlineStatus
dirtyOperations
```

The UI updates immediately.

Network persistence happens after the optimistic local update.

---

# 64. Offline storage

SQLite cannot be directly reached when the browser has no network connection.

Therefore use IndexedDB as a local mirror/queue.

Keep locally:

```text
active plan
today's workout
exercise metadata needed for workout
last-session data
active workout session
pending mutations
timer state
PIN verifier for local unlock
```

SQLite remains authoritative long-term storage.

IndexedDB is operational/offline storage.

---

# 65. Offline write strategy

When completing a set:

```text
1. Update UI immediately
2. Write set to IndexedDB
3. Add sync operation
4. Attempt remote command
5. If successful → mark synced
6. If offline → leave queued
7. Retry when online
```

Show:

```text
✓ Synced
```

or:

```text
○ Offline · saved locally
```

Never block set logging while waiting for the network.

---

# 66. Idempotent sync

Every object gets its UUID on the client.

Example:

```text
Set ID:
72fe...
```

Sending it twice should not create two sets.

Remote commands must therefore be idempotent where offline retries are possible.

For example:

```text
INSERT ... ON CONFLICT(id) DO UPDATE
```

or equivalent domain logic.

This protects against:

```text
request sent
server writes
connection dies before response
client retries
```

---

# 67. Conflict strategy

Because there is one user, you do not need CRDT complexity.

Use:

```text
updatedAt
revision
```

For normal settings:

```text
latest intentional edit wins
```

Workout rows are mostly append/update by UUID and therefore naturally conflict-resistant.

If the same set was changed on two devices, display a conflict instead of silently corrupting it.

That can be a later refinement.

---

# 68. PWA

Provide:

```text
manifest.webmanifest
icons
theme_color
background_color
display: standalone
start_url
```

Create:

```text
src/service-worker.ts
```

SvelteKit automatically bundles/registers a service worker placed in the expected service-worker location, and exposes build/static asset information for cache management.

Cache:

```text
application shell
icons
fonts if self-hosted
static imagery
```

Avoid blindly caching dynamic remote-function traffic.

Domain data needed offline belongs in IndexedDB.

---

# 69. Install experience

When installed:

```text
Ascend
```

should launch standalone without browser chrome.

Use an app icon that works against both light and dark backgrounds.

The installed PWA should reopen the current active workout if one exists.

---

# 70. Suggested route structure

```text
src/routes/

+layout.svelte

unlock/
  +page.svelte

(app)/
  +layout.svelte
  +layout.server.ts

  today/
    +page.svelte

  train/
    +page.svelte

    active/
      +page.svelte

    plans/
      +page.svelte
      new/
        +page.svelte
      [planId]/
        +page.svelte
        edit/
          +page.svelte

    history/
      +page.svelte
      [sessionId]/
        +page.svelte

  progress/
    +page.svelte

    exercises/
      [exerciseId]/
        +page.svelte

    prs/
      +page.svelte

  body/
    +page.svelte

  nutrition/
    +page.svelte

  goals/
    +page.svelte

  calendar/
    +page.svelte

  exercises/
    +page.svelte
    [exerciseId]/
      +page.svelte

  equipment/
    +page.svelte

  timers/
    +page.svelte

  settings/
    +page.svelte
```

---

# 71. Suggested project structure

```text
src/
├─ app.css
├─ service-worker.ts
│
├─ lib/
│  ├─ components/
│  │  ├─ Button.svelte
│  │  ├─ Modal.svelte
│  │  ├─ NumberInput.svelte
│  │  ├─ WeightInput.svelte
│  │  └─ ...
│  │
│  ├─ features/
│  │  ├─ auth/
│  │  │  ├─ auth.remote.ts
│  │  │  └─ ...
│  │  ├─ workouts/
│  │  │  ├─ workouts.remote.ts
│  │  │  ├─ WorkoutExercise.svelte
│  │  │  ├─ WorkoutSet.svelte
│  │  │  └─ ...
│  │  ├─ plans/
│  │  ├─ exercises/
│  │  ├─ body/
│  │  ├─ goals/
│  │  ├─ nutrition/
│  │  └─ timers/
│  │
│  ├─ client/
│  │  ├─ offline/
│  │  ├─ sync/
│  │  ├─ wake-lock/
│  │  └─ timers/
│  │
│  ├─ schemas/
│  │  ├─ workout.ts
│  │  ├─ plan.ts
│  │  ├─ goal.ts
│  │  └─ ...
│  │
│  └─ server/
│     ├─ auth/
│     ├─ db/
│     │  ├─ index.ts
│     │  ├─ schema/
│     │  └─ migrations/
│     ├─ workouts/
│     ├─ plans/
│     ├─ exercises/
│     ├─ body/
│     ├─ goals/
│     └─ nutrition/
│
└─ routes/
```

---

# 72. Drizzle schema organization

Do not put the entire database in one 2,000-line `schema.ts`.

Use:

```text
schema/
  app.ts
  training.ts
  exercises.ts
  equipment.ts
  workouts.ts
  body.ts
  goals.ts
  nutrition.ts
  relations.ts
  index.ts
```

Export everything through `index.ts`.

---

# 73. Remote queries

Likely queries:

```text
getAppBootstrap()
getToday()
getActiveTrainingPlan()
getTrainingPlan(id)
getTrainingPlans()
getPlanDay(id)

getActiveWorkout()
getWorkout(id)
getWorkoutHistory(filters)

getExercise(id)
getExercises()
getExerciseHistory(id)
getExerciseLastPerformance(id)

getEquipment()
getBars()
getPlateInventory()

getBodyOverview()
getBodyWeightHistory(range)

getGoals()

getNutritionDay(date)
getFoods()

getProgressOverview(range)
getPersonalRecords()
```

---

# 74. Remote commands

Likely commands:

```text
unlock(pin)
lock()

startWorkout(...)
updateSession(...)
finishWorkout(...)
abandonWorkout(...)

completeSet(...)
updateSet(...)
deleteSet(...)
addSet(...)

startExercise(...)
replaceExercise(...)
skipExercise(...)

quickLogBodyWeight(...)

createScheduleOverride(...)
```

Plan-management commands/forms:

```text
createPlan
updatePlan
activatePlan
archivePlan
duplicatePlan

createPlanDay
updatePlanDay
deletePlanDay
reorderPlanDays

addPlannedExercise
updatePlannedExercise
reorderPlannedExercises

addPlannedSet
updatePlannedSet
```

---

# 75. Authentication guard

Create:

```ts
requireUnlocked();
```

server helper.

Every protected remote function calls it.

Example architecture:

```text
Remote function
↓
requireUnlocked()
↓
Zod validation
↓
domain service
```

The `(app)` route layout should also verify the session and redirect to:

```text
/unlock
```

if locked.

---

# 76. PIN persistence

Server-side:

```text
random salt
+
slow password hashing function
+
PIN
```

Store only the resulting hash.

Do not put:

```text
1234
```

into SQLite.

On a fresh database, initialization code creates a hash for default `1234`.

---

# 77. Brute-force protection

After several incorrect attempts, introduce progressively larger delays.

Example:

```text
1–4 failures → normal
5 failures   → 30 sec
8 failures   → 2 min
10 failures  → 10 min
```

Since there is only one user, aggressive rate limiting is fine.

---

# 78. Backup and restore

This is extremely important for a personal application containing years of training history.

Settings → Data:

```text
Export Ascend Backup
Import Ascend Backup
Export CSV
Database Info
```

Full backup format:

```text
ascend-backup-2026-09-22.json
```

or optionally the SQLite database itself.

JSON export should include a schema version.

Example:

```json
{
	"format": "ascend",
	"version": 3,
	"exportedAt": "...",
	"data": {}
}
```

Imports should validate with Zod before touching the database.

Then use a transaction.

---

# 79. CSV exports

Useful separate exports:

```text
workouts.csv
sets.csv
body-weight.csv
measurements.csv
nutrition.csv
goals.csv
```

This prevents Ascend from trapping your data.

---

# 80. Database migrations

Use Drizzle Kit migrations.

Every deployed schema version gets a migration.

Never depend on `push` against the production personal database.

Before potentially destructive migrations:

```text
automatic backup
↓
migration
↓
health verification
```

---

# 81. Session recovery

If Ascend crashes or the phone restarts halfway through a workout:

opening the app should show:

```text
WORKOUT IN PROGRESS

Chest + Triceps
Started 47 minutes ago

[ Resume Workout ]
[ End Workout ]
```

Because active-session state exists in both SQLite and IndexedDB.

---

# 82. Accidental-close protection

Never require explicit saving after every set.

Every completed/edited set should autosave.

Finishing a workout merely changes the session state from:

```text
active
```

to:

```text
completed
```

---

# 83. Undo

After destructive actions:

```text
Set deleted                 UNDO
Exercise skipped            UNDO
```

Prefer soft undo over confirmation dialogs everywhere.

Use confirmation for genuinely large actions such as:

```text
Delete training plan
Restore backup
Reset all data
```

---

# 84. Workout substitutions

During a workout:

```text
Machine occupied?

[ Replace Exercise ]
```

Select:

```text
Incline Dumbbell Press
→ Incline Machine Press
```

Record:

```text
planned exercise
actual exercise
reason optional
```

Do not rewrite the original plan.

---

# 85. Extra sets

Sometimes you will perform an additional set.

Allow:

```text
+ ADD SET
```

Mark it as:

```text
unplanned
```

but include it in history.

---

# 86. Skipped sets/exercises

Support:

```text
skipped
```

with optional reason:

```text
pain
equipment unavailable
time
coach instruction
fatigue
other
```

Do not delete skipped planned exercises from the session.

That historical information can be useful.

---

# 87. Pain/discomfort notes

Optional quick indicator:

```text
No issue
Mild discomfort
Pain
```

attached to an exercise or session.

Ascend should only track your observation — it should not diagnose injuries.

---

# 88. Session readiness

Optional pre-workout fields:

```text
energy 1–5
sleep hours
soreness 1–5
motivation 1–5
```

Do not make these mandatory.

If you consistently record them, later analytics may reveal useful patterns.

---

# 89. Search

Global search should eventually find:

```text
exercise
workout
plan
goal
food
note
```

Example:

```text
"lat"
```

immediately finds Lat Pulldown and its history.

---

# 90. Settings

Sections:

```text
Profile / Units

Workout
- auto rest timer
- default rest
- timer sound
- vibration
- keep screen awake
- show RIR
- show RPE
- show warmups

Weight
- kg / lb
- default bar
- plate inventory

Schedule
- week start day
- timezone

Appearance
- system / dark / light

Security
- change PIN
- auto-lock
- lock now

Data
- export
- import
- CSV
- backups

App
- version
- database version
- PWA status
```

---

# 91. No custom CSS policy

Treat this as an architectural rule:

```text
NO <style> blocks
NO .scss
NO CSS modules
NO handwritten selectors
NO @apply
```

Exception:

```css
@import 'tailwindcss';
```

Use Tailwind classes directly.

Shared visual patterns should become Svelte components rather than custom CSS classes.

---

# 92. Accessibility

Even for a one-user app, this improves usability in the gym.

Use:

```text
large touch targets
proper labels
visible focus states
high contrast
inputmode="decimal"
inputmode="numeric"
semantic buttons
aria labels for icon-only actions
```

Do not make important information depend only on color.

---

# 93. Performance

The active workout route should have the highest performance priority.

Avoid loading:

```text
chart libraries
nutrition database
calendar UI
progress photo code
```

into its initial bundle.

Load only:

```text
current session
plan exercise data
last comparable performance
timer
basic equipment data
```

---

# 94. Testing strategy

## Unit tests

Test:

```text
plate calculation
weight conversion
training-day resolution
goal progress
PR detection
1RM calculations
volume calculation
rolling bodyweight averages
timer calculations
PIN validation
schedule rotation
```

## Domain/service tests

Test:

```text
start workout
complete set
finish workout
activate new plan
archive old plan
replace exercise
duplicate plan
backup/import
```

Use a temporary SQLite database.

## Component tests

Especially:

```text
WeightInput
RepInput
WorkoutSet
Timer
PIN keypad
Plan exercise editor
```

## End-to-end tests

Critical workflows:

```text
unlock
start today's workout
log sets
reload browser
resume workout
finish workout
see workout in history
```

And:

```text
go offline
log sets
reload
reconnect
verify synchronization
```

---

# 95. Logging and diagnostics

Settings → Diagnostics:

```text
App version
Database schema version
Last sync
Pending offline mutations
Service worker version
Last backup
```

For development, structured server logs around failed remote functions and database errors.

Never log the PIN.

---

# 96. Data integrity rules

Examples:

```text
completed set must have completedAt

completed session must have endedAt

plan day must belong to its plan

planned set positions must remain ordered

exercise cannot be physically deleted if history references it

bar snapshot must remain even if bar is edited later

session exercise must preserve actual exercise used

weights cannot be negative

reps cannot be negative

RIR must be within configured range
```

Keep these rules in the domain layer, not only in UI validation.

---

# 97. Derived metrics

Ascend can derive:

```text
workout duration
gym duration
sets/session
working sets/session
weekly session count
weekly working sets
exercise volume
weekly volume
estimated 1RM
PRs
training frequency
days since last exercise
bodyweight moving average
weekly bodyweight change
goal progress
nutrition adherence
```

---

# 98. Estimated 1RM

Support one or more algorithms later.

Default perhaps:

```text
Epley
```

Only calculate it for sensible rep ranges.

Do not treat an estimated 1RM as an actual recorded PR.

Display separately:

```text
Actual max
Estimated max
```

---

# 99. Smart future suggestions

Once enough data exists, Ascend can provide factual observations such as:

```text
Last three Lat Pulldown sessions:
65 → 67.5 → 70 kg

Bench Press has remained unchanged for five sessions.

Average workout duration increased from 62 to 74 minutes.

Bodyweight 7-day average fell 0.42 kg this week.
```

I would avoid automatic coaching prescriptions initially.

Your real coach remains responsible for the training program.

Ascend provides the data.

---

# 100. Phase 1 — Foundation

Build:

```text
SvelteKit project
Tailwind 4
Drizzle
SQLite
Zod

PIN lock

PWA manifest
service worker

database migrations
settings
backup/export foundation
```

Definition of done:

```text
installable PWA
unlock with 1234
change PIN
protected routes
SQLite persistence
basic offline app shell
```

---

# 101. Phase 2 — Exercise/equipment system

Build:

```text
exercise library
muscles
equipment
bars
plate inventory
load types
plate calculator
```

Definition of done:

You can completely describe the exercises and equipment used by your coach's current Month 1 plan.

---

# 102. Phase 3 — Training plans

Build:

```text
plan CRUD
plan days
planned exercises
planned sets
ordering
coach notes
schedule mode
weekday schedule
activate/archive plans
```

Definition of done:

Your entire current four-day program is stored in Ascend.

Opening Today tells you exactly which session comes next.

---

# 103. Phase 4 — Workout engine

This is the most important milestone.

Build:

```text
start workout
session timing
exercise list
last-performance comparison
set logging
weight tracking
bars
plates
reps
RIR/RPE
notes
warmup sets
extra sets
skip
substitute
finish session
session summary
autosave
resume interrupted session
```

Definition of done:

You can stop using paper/notes for gym sessions.

---

# 104. Phase 5 — Timers

Build:

```text
session stopwatch
rest countdown
exercise-specific rest
auto start
quick +15/+30 controls
sound
vibration
wake lock
persistent mini timer
standalone stopwatch
interval timer
```

---

# 105. Phase 6 — Offline workout mode

Build:

```text
IndexedDB mirror
pending-operation queue
offline indicator
client UUIDs
idempotent sync
reconnect synchronization
offline active session
```

Test it deliberately with airplane mode.

This should be considered required before trusting Ascend as your only workout log.

---

# 106. Phase 7 — History and progress

Build:

```text
session history
exercise history
PR detection
progress charts
volume charts
calendar
training consistency
muscle-set statistics
```

---

# 107. Phase 8 — Body tracking

Build:

```text
weight log
7-day average
measurement log
body goal
cut/bulk/recomp phases
charts
```

---

# 108. Phase 9 — Goals

Build:

```text
bodyweight goals
strength goals
rep goals
consistency goals
goal dashboard
goal completion history
```

---

# 109. Phase 10 — Nutrition

Build:

```text
daily calorie tracking
protein/carbs/fat
food library
servings
quick macro entry
saved meals
nutrition targets
daily history
```

Do this after the workout system is already excellent.

---

# 110. Phase 11 — Advanced features

Later:

```text
progress photos
plan attachments
coach plan images
CSV analytics
advanced trends
exercise recommendation history
readiness correlations
automatic deload indicators
training-volume muscle maps
home-screen widgets if web platform support permits
share/export a session
printable workout summaries
```

---

# 111. Minimum viable Ascend

The actual MVP should be narrower than the full product.

It needs to do these things exceptionally well:

```text
Unlock with PIN

Enter coach's 4-day plan

Know which day comes next

Show today's exercises

Start workout

Record gym arrival/start/end

Show last weight/reps for each exercise

Record each set
- weight
- reps
- bar
- plates where applicable

Run rest timers

Autosave constantly

Finish workout

See session history

Log bodyweight

Track bodyweight goal

Backup data
```

If those features feel excellent, Ascend is already genuinely useful.

---

# 112. The most important user flow

The entire application should ultimately optimize this:

```text
Open Ascend
↓
Enter PIN
↓
Today
"Month 1 · Day 3"
↓
Start Workout
↓
Exercise 1
See previous performance
↓
Enter weight + reps
↓
Complete set
↓
Rest timer starts
↓
Next set
↓
Next exercise
↓
Finish workout
↓
Session summary
↓
History updated
↓
Next workout now knows today's performance
```

Everything in Ascend should either improve this flow or provide useful information derived from it.

---

# 113. Final architecture summary

```text
                     ASCEND PWA
                         │
             ┌───────────┴───────────┐
             │                       │
         Svelte 5 UI          Offline session cache
      Tailwind CSS 4              IndexedDB
             │                       │
             └───────────┬───────────┘
                         │
                SvelteKit Remote
                   Functions
            query / form / command
                         │
                       Zod
                         │
                 Domain Services
                         │
                     Drizzle
                         │
                      SQLite
```

Server database:

```text
authoritative long-term history
```

IndexedDB:

```text
temporary offline/session resilience
```

Svelte state:

```text
current interactive UI
```

Service worker:

```text
PWA shell/static caching
```

PIN/session cookie:

```text
application access gate
```

That gives Ascend a clean architecture while staying small enough for a single developer and a single user.
