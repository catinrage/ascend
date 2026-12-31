# Changelog

All notable changes to Ascend are documented in this file.

## [0.7.0](https://github.com/catinrage/ascend/compare/v0.6.0...v0.7.0) (2026-12-31)

### Features

- **android:** add a resizable home screen widget for habit check-ins and streaks ([78b3570](https://github.com/catinrage/ascend/commit/78b3570a951bb24ab463b37738ebed84f803ef6c))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.6.0...v0.7.0

## [0.6.0](https://github.com/catinrage/ascend/compare/v0.5.0...v0.6.0) (2026-12-31)

### Features

- **ui:** auto-check passcodes and animate habit progress and streaks ([2950e02](https://github.com/catinrage/ascend/commit/2950e02aa03eb7b6212bd7dff3516c3fea0757f5))

### Bug Fixes

- **habits:** track avoidance daily and preserve past schedules ([b772ccc](https://github.com/catinrage/ascend/commit/b772ccce7017c210f6244eafd9368f2c0939805b))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.5.0...v0.6.0

## [0.5.0](https://github.com/catinrage/ascend/compare/v0.4.1...v0.5.0) (2026-12-30)

### Features

- add habit routines, avoidance logs, shared rewards and a four-character app lock ([7384231](https://github.com/catinrage/ascend/commit/7384231fb6d1e8d1e7af97ff3f962ae416e5e865))
- **habits:** track scheduled check-ins, streaks and completion history ([ef7ef7b](https://github.com/catinrage/ascend/commit/ef7ef7b78e70cd621eb63c22b2d09ddc8cbf955a))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.4.1...v0.5.0

## [0.4.1](https://github.com/catinrage/ascend/compare/v0.4.0...v0.4.1) (2026-12-20)

### Bug Fixes

- **workout:** unwrap Svelte 5 reactive proxies before IndexedDB persistence ([4547a67](https://github.com/catinrage/ascend/commit/4547a670e927b0016b16c74db49395eee028a97c))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.4.0...v0.4.1

## [0.4.0](https://github.com/catinrage/ascend/compare/v0.3.0...v0.4.0) (2026-12-20)

### Features

- **mobile:** add one-tap agent setup copy prompt to MCP settings ([fe550c1](https://github.com/catinrage/ascend/commit/fe550c1198045737363cb770dbff54b090280ded))
- **mobile:** add built-in LAN MCP server to Android app ([0f2ccd8](https://github.com/catinrage/ascend/commit/0f2ccd8b054506a598f0e9925fd4b690961746d9))
- **workout:** add inline bodyweight, added-weight, and assisted set modes ([9b30302](https://github.com/catinrage/ascend/commit/9b30302dd163042466f0171d7c9e1e2ab34a85c5))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.3.0...v0.4.0

## [0.3.0](https://github.com/catinrage/ascend/compare/v0.2.0...v0.3.0) (2026-12-19)

### Features

- **workout:** show past 3 sessions and progressive overload cues during workouts ([f97b049](https://github.com/catinrage/ascend/commit/f97b04942775442e888431b3cbc708f9fe9994bb))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.2.0...v0.3.0

## [0.2.0](https://github.com/catinrage/ascend/compare/v0.1.0...v0.2.0) (2026-12-19)

### Features

- **progress:** add complete per-exercise set history, charts, and practiced directory ([12f6140](https://github.com/catinrage/ascend/commit/12f6140e7d0c9f1f9ab8d51ec3245df8cce9dd6a))

**Full Changelog**: https://github.com/catinrage/ascend/compare/v0.1.0...v0.2.0

## [0.1.0](https://github.com/catinrage/ascend/commits/v0.1.0) (2026-12-19)

### Features

- **release:** automated semver releases, changelogs, and in-app auto-updater ([0d7505b](https://github.com/catinrage/ascend/commit/0d7505b5a824557d54f36d9b378bc7fff9f7be39))
- **mobile:** add standalone Capacitor mobile app with on-device SQLite ([751e896](https://github.com/catinrage/ascend/commit/751e896290f4569ea9c5b67b41b7844dd1e9fc68))
- **workout:** support full offline workout flow and sync queue ([fcf8785](https://github.com/catinrage/ascend/commit/fcf8785d1721bde01b5fd93d452892fd059c7ec4))
- **achievements:** badges, weekly streaks and levels ([#5](https://github.com/catinrage/ascend/pull/5)) ([0c45787](https://github.com/catinrage/ascend/commit/0c45787dde954df49fb229cfa16e97ad24b77f72))
- **workout:** do exercises in any order and track assisted machines ([225e3ee](https://github.com/catinrage/ascend/commit/225e3ee70cd392404ef0dc9615901ff8209ced98))
- **workout:** redesign the set, rest and done screens ([c591d4b](https://github.com/catinrage/ascend/commit/c591d4b1ef06dcea8d1007d67ea9a201df79e2ac))
- **workout:** log a set in one tap, rest, then move on ([7406919](https://github.com/catinrage/ascend/commit/74069196668b422072481a0629cd93dac70b4d88))
- **body:** average several weigh-ins on the same day ([b2415c3](https://github.com/catinrage/ascend/commit/b2415c3e07d41970730ebec02782e1f2d3529975))
- **ui:** start and track home workouts on off-gym days ([96a6faf](https://github.com/catinrage/ascend/commit/96a6faf35daa0c822195794caa5bb0053b5730bf))
- **workouts:** record home workouts outside the plan ([3ebe6ba](https://github.com/catinrage/ascend/commit/3ebe6ba4174136d4f4b102805a885e30120427fa))

### Bug Fixes

- **ci:** use preinstalled sdkmanager instead of removed Android tools package ([6008060](https://github.com/catinrage/ascend/commit/6008060f284002dc946586173001d9010c44cb07))
- **library:** describe Cat Stretch as a move done for reps ([629e0c2](https://github.com/catinrage/ascend/commit/629e0c27d38519eb63df093578af4b551a326578))
- **assistant:** remove blank gaps between tool badges ([b90b99f](https://github.com/catinrage/ascend/commit/b90b99fb0056952bee1e110ad4ff9db56dc23726))
- **library:** count cat and cow stretches in reps, add Cat-Cow Stretch ([acbfde1](https://github.com/catinrage/ascend/commit/acbfde16a4053109aac123162a7ea902007adbc9))
- **goals:** set a time target for timed exercises ([503c7e3](https://github.com/catinrage/ascend/commit/503c7e30cad9f353eb41c8a6f1ad4f2735c0530b))

### Improvements

- Log each side separately, celebrate records, lock-screen rest alerts, auto backups, insights, supersets ([#4](https://github.com/catinrage/ascend/pull/4)) ([e22d602](https://github.com/catinrage/ascend/commit/e22d602446bcb88df3dfb859f1d0d41c9ac93282))

**Full Changelog**: https://github.com/catinrage/ascend/commits/v0.1.0
