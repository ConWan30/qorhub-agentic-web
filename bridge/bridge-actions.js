// Read-only cross-site Open Agentic Web action bridge for QorHub Agentic Receipt Desk.
// Runs in a hidden bridge frame so peer agentic websites can invoke QorHub's local
// WebAssembly receipt checker without any central server or state mutation.
import {
  checkSampleBundle,
  checkCustomBundle,
  runConformanceSuite,
  explainFailureClass,
} from "../wasm/qor-engine.js";

class BridgeActions {
  // Strictly read-only cryptographic checks: safe to share with any Open Agentic Web peer.
  static CALLERS = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.checkSampleBundleAction());
    actions.register(BridgeActions.inspectBundleV2Action());
    actions.register(BridgeActions.runConformanceSuiteAction());
    actions.register(BridgeActions.explainFailureClassAction());
  }

  static checkSampleBundleAction() {
    return {
      name: "check_sample_bundle",
      description:
        "Run QorHub's local WebAssembly ML-DSA-65 + Ed25519 checker on a built-in qor.bundle.v2 scenario ('pass', 'mutated_head', or 'missing_policy'). Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          scenario: {
            type: "string",
            enum: ["pass", "mutated_head", "missing_policy"],
            description: "Built-in scenario name.",
          },
        },
      },
      execute: (args) => checkSampleBundle((args && args.scenario) || "pass"),
    };
  }

  static inspectBundleV2Action() {
    return {
      name: "inspect_bundle_v2",
      description:
        "Inspect a peer-supplied qor.bundle.v2 JSON receipt locally in WebAssembly against caller-pinned headSha, treeSha256, and policyJson. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["bundleJson"],
        properties: {
          bundleJson: { type: "string", description: "Raw qor.bundle.v2 JSON string." },
          headSha: { type: "string", description: "Pinned 40-hex commit head SHA." },
          treeSha256: { type: "string", description: "Pinned 64-hex tree SHA-256." },
          policyJson: { type: "string", description: "Pinned SoD policy JSON." },
        },
      },
      execute: (args) => checkCustomBundle(args || {}),
    };
  }

  static runConformanceSuiteAction() {
    return {
      name: "run_conformance_suite",
      description:
        "Run all 34 QorHub cryptographic conformance vectors in local WebAssembly and return pass/fail counts. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => runConformanceSuite(),
    };
  }

  static explainFailureClassAction() {
    return {
      name: "explain_failure_class",
      description:
        "Explain a QorHub check code and return concrete remediation steps. Read-only.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code"],
        properties: {
          code: { type: "string", description: "Check code to explain." },
        },
      },
      execute: (args) => explainFailureClass(args && args.code),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
