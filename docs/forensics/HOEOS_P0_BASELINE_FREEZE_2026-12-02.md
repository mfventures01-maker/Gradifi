# HOEOS P0 Baseline Freeze

**Freeze ID:** HOEOS-P0-FREEZE-2026-12-02  
**Repository:** mfventures01-maker/Gradifi  
**Baseline ref:** integration/gradifi-primary-2026-11-20  
**Baseline commit:** 094230a46157d2fd89e9dabfbd0f402abe955a60  
**Working branch:** repair/p0-g5-g4-offset-certification-2026-12-02  
**Purpose:** Preserve G5 scoring fixtures and the existing API/persistence contract before G4 offset-test completion.

## 1. Freeze rules

This batch may add tests and certification documentation only. It must not alter:

- G5 scoring formulas, thresholds, token coverage, aggregation, finding identity, evidence provenance, engine version, or policy version.
- API request/response behavior or persistence semantics.
- Database schemas, migrations, Edge Functions, Supabase state, or production data.

Any later repair must be separately proposed and reviewed against this freeze.

## 2. G5 scoring authority and frozen fixtures

The baseline uses the browser deterministic engine and canonical normalizer below. Browser/Edge parity remains an independent contract.

| File | Baseline blob SHA |
|---|---|
| src/services/verify/deterministicEngine.ts | 752c9ff9bf71f58c5edb3a8a9fdee472f9ed2845 |
| src/services/verify/documentNormalizer.ts | 76856c1049bbc9276a85f11ef61c00e660d36d86 |
| src/services/verify/types.ts | 1ea85fa1bd9d92759244ba43986f4bdea51b2d53 |
| tests/granularSimilarityResult.test.ts | 8c0327a60db2aa0deeca31cead7b46d2982ebf7d |
| tests/g5BrowserEdgeContractParity.test.ts | 5620ad5a3f70b3e5d8b3dc1db2f12f2770fa9abb |

### Frozen scoring fixture outcomes

The existing `tests/granularSimilarityResult.test.ts` contains the three baseline comparisons. These expected outcomes are immutable for this batch:

| Fixture | Expected overallSimilarity | Findings | Engine | Policy |
|---|---:|---|---|---|
| SAMPLE_TEXT_A compared with itself | 100 | Non-empty | SIM-V1 | 2026.09-academic-evidence |
| SAMPLE_TEXT_A compared with unrelated document | 0 | Empty | SIM-V1 | 2026.09-academic-evidence |
| SAMPLE_TEXT_A compared with SAMPLE_TEXT_B_PARTIAL | 34.1 | Non-empty | SIM-V1 | 2026.09-academic-evidence |

Additional existing assertions freeze deterministic JSON repeatability, granular/public result equivalence, and the presence of paragraph and sentence evidence.

**Required guard:** run this existing suite in the P0 CI workflow. Do not regenerate or loosen its expected values to make a test pass.

## 3. G4 offset and rendering baseline

| File | Baseline blob SHA |
|---|---|
| src/services/verify/canonicalTextOffsetService.ts | 5e90c890371b0dc6351838847c2340c7bd819ab9 |
| src/services/verify/matchedTextHighlightingService.ts | 64a6257108c4e5bfe4ab092f327fa8f6d04bad8a |
| src/components/verify/highlightUtils.ts | ea712e052e59d02e2fe06b153219ef19c3960a43 |
| tests/canonicalTextOffsetModel.test.ts | e9cf7724a3861fc2607622aa7c9b5822fb575f63 |
| tests/g4-offset-invariants.test.ts | 8f2aa7f1756915f7c96d11e0a1625a4f61fd622f |
| vitest.config.ts | 8f0bb589cc4ccacae0fffa1029c767822b8bab10 |

The canonical offset service declares:
- UTF-16 code-unit offsets, matching JavaScript string indexing and `String.slice`.
- Half-open intervals `[startOffset, endOffset)`.
- Slice invariant: `canonicalText.slice(startOffset, endOffset) === span.text`.
- The canonical document builder converts CRLF and CR line endings to LF before constructing offsets.

The existing `g4-offset-invariants.test.ts` and `g2_offset_fidelity.test.ts` are excluded from the default Vitest suite at baseline. The former is a self-running assertion script, not a conventional Vitest suite. This batch adds a conventional Vitest integration suite rather than silently treating the excluded script as executed.

## 4. API and persistence contract freeze

The following source files are frozen by baseline blob SHA:

| File | Baseline blob SHA |
|---|---|
| api/verify/run.ts | 8b01f0fb23f6d0d4092d887972db498fa829e0af |
| api/verify/persist.ts | a85418fda6fa58882a0935b9862a6f805ba934dd |
| api/verify/compare-correction.ts | d783dccdf5eb802b9c9058491d53c3d3d567d33d |
| src/services/verify/server/persistenceServerHandler.ts | e84ccd7ac0dbf1affd59e0828545638f306be58a |
| src/services/verify/server/verifyServerPlugin.ts | 3edf12f79729545c994efad0a31d4dcf25712cc8 |
| tests/verificationPersistence.test.ts | 806ed8d74a9b3daecffc24ae6ba0369eee0ac30a |
| tests/verificationRunPersistenceServer.test.ts | 41549aa6635ad0fc48aa0f3d4851a00df3eb7214 |
| tests/verifyPersistenceAuthorization.test.ts | 8b657ca6910a404850b077350e892d0baec8a88d |

### Frozen responsibilities and semantics

1. Public trial verification remains a separate token-gated path. `api/verify/run.ts` accepts POST, validates trial token and mode, consumes the trial token before execution, and returns the established success/error envelope.
2. Authenticated persistence remains a separate bearer-authenticated path. Vercel's `api/verify/persist.ts` and Vite's `/api/verify/persist` middleware both delegate to `handlePersistenceServerRequest`.
3. The persistence handler validates canonical text, hashes, evidence material, versions, correction lineage, active actor and workspace before invoking the atomic `persist_verification_run_and_receipt` RPC.
4. The handler's successful semantic statuses are `CREATED` and `IDEMPOTENT_EXISTS`.
5. A repeated persistence request must not create a second authoritative run or receipt; it must return the established idempotent outcome.
6. The authenticated correction-comparison route remains separate from public trial comparison.

### Known discrepancy preserved as a repair target

The Vite plugin still contains a legacy conflict branch returning `ALREADY_PERSISTED`, while the shared persistence handler returns `CREATED` or `IDEMPOTENT_EXISTS`. This is recorded, not silently reconciled in the freeze. The canonical semantic response is the shared handler's `CREATED` / `IDEMPOTENT_EXISTS` contract. Adapter parity repair belongs to the separate P0.2 workstream.

### Existing persistence test coverage

The current workflow already runs persistence authorization and persistence tests across G6, G8 and G10. This freeze does not claim Vite/Vercel runtime parity has been certified. It preserves the contract and test sources for that separate test assignment.

## 5. Baseline CI evidence

At freeze time, GitHub Actions run **46022890761** (run number **242**) for baseline commit `094230a46157d2fd89e9dabfbd0f402abe955a60` completed successfully. Its G4 and G5 workflow steps completed successfully.

This is baseline CI evidence only. It does not prove that the excluded legacy offset scripts ran, nor does it certify deployed runtime behavior.

## 6. Required change boundary and acceptance

Allowed in this batch:
- Add a conventional Vitest G5-to-G4 evidence-highlighting integration suite.
- Add Unicode, repeated occurrence, overlap, line-ending and safe-rendering offset assertions.
- Add the new suite to the existing G4 CI step.
- Add the frozen granular G5 fixture suite to the G5 CI step.

Prohibited in this batch:
- Changes to deterministic scoring or normalization implementation.
- Changes to G5 expected values.
- Changes to API or persistence implementation.
- Changes to migrations, Supabase or production data.

Acceptance:
- G5 scoring implementation files remain byte-identical to the baseline.
- Frozen G5 fixture expectations remain unchanged and pass.
- New G4/G5 integration tests pass in GitHub Actions.
- CI logs identify the exact test command and result.
- Any failure is reported as FAIL or BLOCKED, never masked by changing scoring expectations.
