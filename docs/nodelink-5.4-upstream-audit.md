# NyxLink 5.4 development — upstream contract audit

The 5.3.0 GitHub release and its RC tags are historical and immutable. Proposed 5.4.0 is additive; final numbering depends on npm inventory and API compatibility. The package is not released by this document.

| NodeLink upstream proposal | SDK status at this revision |
| --- | --- |
| #265 rich media | Optional, detached typed `Track.getNodeLinkMediaMetadata()` and standalone reader implemented; explicit external `/v4/loadmedia` lookup added with identity validation and no provider outage circuit penalty |
| #266 advanced lyrics | Existing raw response/events preserve payload; optional provider annotations and timing types added; validated, detached playback event reader implemented; raw event payloads remain unchanged |
| #267 visualization | Optional server player JSON snapshot contract reviewed; validated SDK reader implemented |
| #268 analysis | Optional processed-output snapshot contract reviewed; validated SDK reader implemented |
| #269 Protected processing | Existing normalizer boolean does not establish new server options/telemetry; validated resource telemetry reader implemented; server configuration remains server-owned |
| #270 AutoMix safety | Server-internal corrections; client transition compatibility and real playback tests pending |

These are open upstream proposals, not a promise of availability in an official NodeLink version. No new audio-processing responsibilities are moved into NyxLink. Use an exact pinned fork revision for experimental integration, never silently assume unsupported features. Do not fetch provider URLs server-side without separate security/egress policy. A metadata reader does not guarantee artwork availability or playback.

The next release must preserve 5.3 API compatibility, regenerate public declarations and verify unit, packaging, real backend, voice, endurance and npm registry evidence on the exact release commit. No historical tags should be moved. The npm publication workflow remains validation-only.

A read-only registry inventory workflow was added to obtain npm versions and dist-tags without publication credentials. Public npm inventory confirmed latest=5.3.0, next=5.3.0-rc.2 and dev=0.1.0-dev.3 with no 5.4 versions at inspection. PR #53 merged the v5.3 history into dev and verified both prior heads remain ancestors. The development manifest is now 5.4.0-dev.1 with publishConfig.tag=dev. No 5.4 package or Git tag has been published.

## Pinned proposal interoperability matrix

The `NodeLink proposal compatibility` workflow independently compiles each of the six exact fork commits and tests the actual module output against NyxLink readers or the upstream AutoMix safety helpers using synthetic data/PCM. This does not copy or redistribute NodeLink modules. No provider credentials, Discord token, combined upstream build, server network route or audible transition are exercised. Results must be checked in Actions; creating the workflow is not evidence of a pass.

The six independent proposal jobs succeeded on 37fa0793d7f567cef97a0897091635082c3c943d ([CI evidence](https://github.com/SebasLoadJs/NyxLink/actions/runs/45907683272)). The scope remains synthetic module interoperability, not live server/voice acceptance.

## 2026-11-28 — upstream refresh

Upstream dev advanced from `86c6a00d022cbf1cafdbc5eea39a2b7033637485` to `f0c1f5adcec3ef0c24b017ad5ef3993690bfef06` (three commits; GitHub compare lists no changes under `src/api/` or `src/typings/api/`). All six proposals remain open and unmerged. Refresh the independent module matrix and its exact-revision allowlist together to the following observed heads. Historical passing runs do not certify these new heads.

| Proposal | Exact fork revision |
| --- | --- |
| #265 | `d0c3f9348a28d2e3fbc5e7f689cae6e86fadad9a` |
| #266 | `13c12ad1653436ed4ff96626d422f54ae65f4fca` |
| #267 | `e84a0a35958650d252461418123a5c82aef8395a` |
| #268 | `2f62c8b4d873636cff58062597f943ef9579a5b7` |
| #269 | `7df140312bf06214366b07c8a2a93acc93c76712` |
| #270 | `017c6cc7ae341ba105849647711fc90d552b1d76` |

Compatibility remains pending CI. No changes are pushed to the NodeLink proposals by this refresh.

## 2026-11-29 — TTML timing refresh

All six proposal modules passed at `7b2d4ef` ([CI](https://github.com/SebasLoadJs/NyxLink/actions/runs/46111460976)). The stable candidate `9b609d2` passed all six triggered general workflows, with 1,196 tests per Node version and 29 Redis tests per version; its proposal evidence refers to the earlier tested revision. PR #266 subsequently advanced by three commits to `0c0c8ff8e757124f9bda5f4132617e9d9580da24`, changing only TTML timing implementation and its generated JavaScript. The refreshed matrix tests actual parser output through playback lyrics and the SDK event reader for relative TTML times, absolute iTunes times and bare seconds; it remains synthetic interoperability, not provider or audible acceptance. The other five PR heads remain unchanged and all six remain open. No SDK source or stable branch changes are made by this refresh.

## 2026-11-29 — first upstream merges

Official NodeLink dev advanced 51 commits to `e7a7b1644cfa5f97e08c48494a88d8ac544f0453`. PR #266 (Advanced Lyrics) merged as `72482b751d0a73d1ef048b8fa3c7fc73ca5b4411`; PR #267 (visualization) merged as `e7a7b1644cfa5f97e08c48494a88d8ac544f0453`. PRs #265, #268, #269 and #270 remain open at the previously pinned revisions. Official dev contains other changes as well, including loadTracks/decodeTracks, source/lyrics managers and provider typings; this is not a claim of complete API audit of those changes. The expanded interoperability matrix builds the official checkout and repeats the TTML and PCM visualization assertions at the combined official revision. These two additional jobs are pending, not evidence of live playback or a released NodeLink version.

## 2026-11-29 — collection metadata parity

Official NodeLink dev revision `6d660036d6fb831d7bb7e08373e55cf5c91a8413` normalizes album and playlist responses in [playlistNormalizer.ts](https://github.com/PerformanC/NodeLink/blob/6d660036d6fb831d7bb7e08373e55cf5c91a8413/src/utils/playlistNormalizer.ts). NyxLink previously discarded the extended fields in `SearchResult`. The new optional `playlistMetadata` projection exposes the provided collection identifiers, artwork, creator, source, counts, durations, flags and dates. Missing and explicit null values remain distinct. Counts and durations describe the upstream response, not SDK filtering or playlistLoadLimit; the legacy `playlistInfo` and `playlistPluginInfo` are unchanged. URL strings are metadata, not fetched or validated destinations. Regression coverage includes Manager.search, caching, legacy responses and malformed optional fields. Exact revision CI and live provider acceptance remain pending.

The earlier two merged-module jobs passed alongside all six isolated jobs ([CI](https://github.com/SebasLoadJs/NyxLink/actions/runs/46238015695)). The earlier statement that no 5.4 npm package exists is historical: `5.4.0-dev.1` subsequently passed [public npm installation checks](https://github.com/SebasLoadJs/NyxLink/actions/runs/46235477614). No RC or stable 5.4 publication is claimed.
