// Shared ES module wrapper around QorHub's local Rust-to-Wasm ML-DSA-65 + Ed25519 kernel.
// Zero network calls: operates strictly on in-memory staged scripts in wasm/.

let cachedVerifier = null;

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export const FAILURE_CATALOG = {
  CRYPTOGRAPHIC_CHAIN_VALID_UNANCHORED: {
    status: "PASS",
    summary:
      "KEL roots are pairwise disjoint, caller dual pins match, cached KEL chains check, and session seals match.",
    remediation:
      "No failure. Keep in mind this is an offline cryptographic check against caller-supplied pins; anchor receipts in your own transparency log if rollback protection is required.",
  },
  FAIL_SOD_VIOLATION: {
    status: "FAIL",
    summary:
      "Separation-of-duties or commit-pin check failed closed (for example, HEAD_SHA_MISMATCH or overlapping builder/reviewer KEL roots).",
    remediation:
      "Confirm the caller-pinned head_sha and tree_sha256 match the exact commit reviewed in the bundle, and ensure BUILDER, REVIEWER, WITNESS, and MERGE_AUTHORITY use disjoint key event logs.",
  },
  HEAD_SHA_MISMATCH: {
    status: "FAIL",
    summary:
      "The bundle's signed head_sha does not match the caller-pinned head_sha.",
    remediation:
      "Re-run the review against the target commit SHA and regenerate the qor.bundle.v2 handoff receipt, or fix the caller's pinned head_sha.",
  },
  DUAL_PIN_REQUIRED: {
    status: "FAIL",
    summary:
      "Caller head_sha, tree_sha256, and a pinned SoD policy JSON are all required before a bundle check can pass.",
    remediation:
      "Supply all three caller-pinned inputs: 40-hex head_sha, 64-hex tree_sha256, and a non-empty SoD policy JSON object.",
  },
  POLICY_PIN_REQUIRED: {
    status: "FAIL",
    summary:
      "Fail-closed policy gate: no caller-pinned SoD policy was supplied for the bundle check.",
    remediation:
      "Pass the repository's pinned SoD policy JSON (defining required roles and disjoint key rules) alongside the bundle.",
  },
  BAD_SIGNATURE: {
    status: "FAIL",
    summary:
      "An Ed25519 or ML-DSA-65 signature did not match its canonical JCS payload bytes and public key.",
    remediation:
      "Check whether the bundle JSON was modified after signing or signed with a different key than the pinned key event log.",
  },
  NON_CANONICAL_BYTES: {
    status: "FAIL",
    summary:
      "The input payload violates strict canonical JSON (RFC 8785 / JCS) or contains disallowed control characters.",
    remediation:
      "Serialize the bundle with strict JCS canonicalization (LF line endings only, no BOM, no duplicate keys, no floats).",
  },
};

export function getVerifier() {
  if (cachedVerifier) return cachedVerifier;
  const Q = globalThis.QorCheck;
  if (!Q || typeof globalThis.QOR_WASM_BASE64 !== "string") {
    throw new Error("QorHub Wasm kernel scripts are not loaded in this document.");
  }
  const bytes = base64ToBytes(globalThis.QOR_WASM_BASE64);
  cachedVerifier = Q.loadVerifierChecked(bytes, globalThis.QOR_WASM_SHA256);
  return cachedVerifier;
}

export function getKernelMeta() {
  return {
    wasmSha256: globalThis.QOR_WASM_SHA256 || "unknown",
    conformanceVectorCount: 34,
    sampleHeadSha: globalThis.QOR_BUNDLE_V2_HEAD || "",
    sampleTreeSha: globalThis.QOR_BUNDLE_V2_TREE || "",
    samplePolicy: globalThis.QOR_BUNDLE_V2_POLICY || "",
  };
}

export function emitPipelineEvent(detail) {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent("qor:pipeline-event", { detail }));
  }
}

export function checkSampleBundle(scenario = "pass") {
  const t0 = performance.now();
  const Q = globalThis.QorCheck;
  const verifier = getVerifier();
  const bundleText = globalThis.QOR_BUNDLE_V2;
  const head = globalThis.QOR_BUNDLE_V2_HEAD || "";
  const tree = globalThis.QOR_BUNDLE_V2_TREE || "";
  const policy = globalThis.QOR_BUNDLE_V2_POLICY || "";

  let usedHead = head;
  let usedPolicy = policy;
  let scenarioLabel = "Passing Receipt (qor.bundle.v2)";

  if (scenario === "mutated_head") {
    usedHead = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    scenarioLabel = "Mutated Head SHA (HEAD_SHA_MISMATCH)";
  } else if (scenario === "missing_policy") {
    usedPolicy = "";
    scenarioLabel = "Missing Policy Pin (DUAL_PIN_REQUIRED)";
  }

  const res = Q.bundleV2Verdict(verifier, bundleText, "", usedHead, tree, usedPolicy);
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  const code = res.pass ? res.verdict : (res.code || "FAIL_CLOSED");
  const advice =
    FAILURE_CATALOG[code] ||
    (String(res.explanation || "").includes("HEAD_SHA_MISMATCH")
      ? FAILURE_CATALOG.HEAD_SHA_MISMATCH
      : FAILURE_CATALOG.FAIL_SOD_VIOLATION);

  const payload = {
    ok: true,
    scenario,
    scenarioLabel,
    pass: Boolean(res.pass),
    verdict: res.verdict || (res.pass ? "PASS" : "FAIL"),
    code,
    label: res.label,
    explanation: res.explanation,
    remediation: advice.remediation,
    pinnedHeadSha: usedHead || "(missing)",
    pinnedTreeSha256: tree,
    policySupplied: Boolean(usedPolicy),
    wasmSha256: globalThis.QOR_WASM_SHA256,
    elapsedMs,
  };

  emitPipelineEvent({
    type: "sample_check",
    source: "engine",
    nodes: res.pass ? ["front_desk", "receipt_checker"] : ["front_desk", "receipt_checker", "policy_advisor"],
    payload,
  });
  return payload;
}

export function checkCustomBundle({ bundleJson, headSha, treeSha256, policyJson }) {
  const t0 = performance.now();
  const Q = globalThis.QorCheck;
  const verifier = getVerifier();
  const rawBundle = typeof bundleJson === "string" ? bundleJson : JSON.stringify(bundleJson || {});
  const res = Q.bundleV2Verdict(
    verifier,
    rawBundle,
    "",
    String(headSha || "").trim(),
    String(treeSha256 || "").trim(),
    String(policyJson || "").trim()
  );
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  const code = res.pass ? res.verdict : (res.code || "FAIL_CLOSED");
  const advice = FAILURE_CATALOG[code] || {
    status: res.pass ? "PASS" : "FAIL",
    summary: res.explanation || "Check completed.",
    remediation: res.pass
      ? "Offline cryptographic check passed against your caller-supplied pins."
      : "Inspect the bundle JSON, head_sha, tree_sha256, and SoD policy JSON pins.",
  };

  const payload = {
    ok: true,
    scenario: "custom",
    scenarioLabel: "Custom Bundle Check (qor.bundle.v2)",
    pass: Boolean(res.pass),
    verdict: res.verdict || (res.pass ? "PASS" : "FAIL"),
    code,
    label: res.label,
    explanation: res.explanation,
    remediation: advice.remediation,
    wasmSha256: globalThis.QOR_WASM_SHA256,
    elapsedMs,
  };

  emitPipelineEvent({
    type: "custom_check",
    source: "engine",
    nodes: res.pass ? ["front_desk", "receipt_checker"] : ["front_desk", "receipt_checker", "policy_advisor"],
    payload,
  });
  return payload;
}

export function runConformanceSuite() {
  const t0 = performance.now();
  const Q = globalThis.QorCheck;
  const verifier = getVerifier();
  const res = Q.conformanceVerdict(verifier, globalThis.QOR_CONFORMANCE_V0);
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;

  const payload = {
    ok: true,
    scenario: "conformance",
    scenarioLabel: "34-Vector Conformance Suite",
    pass: Boolean(res.pass),
    passed: res.passed,
    failed: res.failed,
    total: res.total,
    verdict: res.pass ? "CONFORMANCE_VECTORS_MATCH" : "CONFORMANCE_FAIL",
    code: res.pass ? "CONFORMANCE_34_OF_34" : (res.code || "CONFORMANCE_MISMATCH"),
    label: res.label,
    explanation: res.explanation,
    remediation: res.pass
      ? "All 34 conformance vectors matched the pinned digest in local WebAssembly."
      : "Rebuild the Wasm artifact and re-check the pinned conformance vector digest.",
    wasmSha256: globalThis.QOR_WASM_SHA256,
    elapsedMs,
  };

  emitPipelineEvent({
    type: "conformance",
    source: "engine",
    nodes: ["front_desk", "receipt_checker"],
    payload,
  });
  return payload;
}

export function listFailureClasses() {
  return {
    ok: true,
    classes: Object.entries(FAILURE_CATALOG).map(([code, info]) => ({
      code,
      status: info.status,
      summary: info.summary,
    })),
  };
}

export function explainFailureClass(code) {
  const key = String(code || "").trim().toUpperCase();
  const entry = FAILURE_CATALOG[key];
  const payload = entry
    ? { ok: true, found: true, code: key, ...entry }
    : {
        ok: true,
        found: false,
        code: key || "UNKNOWN",
        status: "FAIL",
        summary: "Unlisted failure code. Use list_failure_classes to see the catalog.",
        remediation:
          "Inspect the raw Wasm verdict JSON and confirm the bundle conforms to qor.bundle.v2 with caller-supplied head_sha, tree_sha256, and policy JSON.",
      };

  emitPipelineEvent({
    type: "explain_failure",
    source: "engine",
    nodes: ["front_desk", "policy_advisor"],
    payload,
  });
  return payload;
}
