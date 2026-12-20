# Vendored: AllWeatherJS

- Upstream: https://github.com/maxliebscher/AllWeatherJS
- Version 0.3.0, commit `8e715ffa6f6e8761f96f9fff88a0ad16f54db00a` (2026-12-20)
- License: MIT, Copyright (c) 2026 Max Liebscher and AllWeatherJS contributors (`vendor/allweatherjs/LICENSE`; also in muriel's `THIRD_PARTY_NOTICES.md`)
- Peer: three `>=0.185.1 <0.188`

## What is here

`vendor/allweatherjs/` holds upstream's `src/` (unchanged), `LICENSE`, `README.md` and `docs/*.md`: the runtime and the guides, which is what upstream's own npm package ships. Upstream's README links to `docs/media/` pictures and films, which are not copied; they are on the upstream site.

Not copied: `demo/`, `examples/`, `tools/`, `test/`, `docs/media/` (about 270 MB of films and pictures), `index.html` and the lockfile.

## Updating

1. Clone upstream at the new commit.
2. Replace `vendor/allweatherjs/src` and the three files and `docs/*.md` above, unchanged.
3. Update the commit, version and peer range here and in `package.json`.
4. Run `node --test tests/weather.test.mjs` from the repository root.

Muriel's own code is `clock.mjs` and `host.mjs`; nothing under `vendor/` is edited.
