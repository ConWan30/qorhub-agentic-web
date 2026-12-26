// Registers QorHub Agentic Receipt Desk's local read-only WebAssembly actions
// with the Open Agentic Web runtime.
import {
  checkSampleBundle,
  checkCustomBundle,
  runConformanceSuite,
  listFailureClasses,
  explainFailureClass,
} from "./wasm/qor-engine.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.checkSampleBundleAction());
    actions.register(SiteActions.checkCustomBundleAction());
    actions.register(SiteActions.runConformanceSuiteAction());
    actions.register(SiteActions.listFailureClassesAction());
    actions.register(SiteActions.explainFailureClassAction());
  }

  static checkSampleBundleAction() {
    return {
      name: "check_sample_bundle",
      description:
        "Run QorHub's local Rust-to-Wasm ML-DSA-65 + Ed25519 checker on one of the built-in qor.bundle.v2 scenarios: 'pass' (valid receipt), 'mutated_head' (HEAD_SHA_MISMATCH / FAIL_SOD_VIOLATION), or 'missing_policy' (DUAL_PIN_REQUIRED). Read-only, zero network calls.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          scenario: {
            type: "string",
            enum: ["pass", "mutated_head", "missing_policy"],
            description: "Which built-in qor.bundle.v2 scenario to run.",
          },
        },
      },
      execute: (args) => checkSampleBundle((args && args.scenario) || "pass"),
    };
  }

  static checkCustomBundleAction() {
    return {
      name: "check_custom_bundle",
      description:
        "Check a caller-supplied qor.bundle.v2 JSON string locally in WebAssembly against caller-pinned headSha, treeSha256, and policyJson. Read-only, zero network calls.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["bundleJson"],
        properties: {
          bundleJson: {
            type: "string",
            description: "Raw JSON string of a qor.bundle.v2 handoff receipt.",
          },
          headSha: {
            type: "string",
            description: "Caller-pinned 40-hex commit head SHA.",
          },
          treeSha256: {
            type: "string",
            description: "Caller-pinned 64-hex tree SHA-256 digest.",
          },
          policyJson: {
            type: "string",
            description: "Caller-pinned SoD policy JSON string.",
          },
        },
      },
      execute: (args) => checkCustomBundle(args || {}),
    };
  }

  static runConformanceSuiteAction() {
    return {
      name: "run_conformance_suite",
      description:
        "Run all 34 QorHub cryptographic conformance vectors locally in WebAssembly and return passed/failed counts and the Wasm SHA-256 fingerprint. Read-only.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => runConformanceSuite(),
    };
  }

  static listFailureClassesAction() {
    return {
      name: "list_failure_classes",
      description:
        "List QorHub's documented check codes and fail-closed failure classes.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => listFailureClasses(),
    };
  }

  static explainFailureClassAction() {
    return {
      name: "explain_failure_class",
      description:
        "Explain a QorHub check code (such as CRYPTOGRAPHIC_CHAIN_VALID_UNANCHORED, FAIL_SOD_VIOLATION, HEAD_SHA_MISMATCH, DUAL_PIN_REQUIRED, POLICY_PIN_REQUIRED, BAD_SIGNATURE) and return concrete remediation steps.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code"],
        properties: {
          code: {
            type: "string",
            description: "The check code to explain.",
          },
        },
      },
      execute: (args) => explainFailureClass(args && args.code),
    };
  }
}

export const registerActions = SiteActions.registerActions;
