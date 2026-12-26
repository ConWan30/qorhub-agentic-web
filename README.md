# QorHub Agentic Receipt Desk

A conforming **Open Agentic Web** site (MVP Profile 0.3) built for Cognizant's **Open Agentic Web Challenge**, hosted at:

**https://conwan30.github.io/qorhub-agentic-web/**

## What It Does

QorHub Agentic Receipt Desk solves a core trust problem for browser-native agent networks: **how a browser agent checks another site's signed handoff receipt without relying on a central server.**

- **3-Agent Browser Network (`qorhub_receipt_desk.network.json`):**
  1. **`front_desk`** — Routes visitor and peer-site receipt checks, conformance runs, and failure explanations.
  2. **`receipt_checker`** — Runs QorHub's compiled Rust-to-Wasm **ML-DSA-65 + Ed25519** checker locally in the browser (`check_sample_bundle`, `check_custom_bundle`, `run_conformance_suite`, `list_failure_classes`).
  3. **`policy_advisor`** — Translates fail-closed check codes (`CRYPTOGRAPHIC_CHAIN_VALID_UNANCHORED`, `FAIL_SOD_VIOLATION`, `HEAD_SHA_MISMATCH`, `DUAL_PIN_REQUIRED`, `POLICY_PIN_REQUIRED`) into concrete remediation steps.
- **Zero-Key Instant Workbench:** All 4 scenarios (passing `qor.bundle.v2`, mutated head SHA, missing policy pin, and the full 34-vector conformance suite) plus custom JSON drag-and-drop run 100% locally in WebAssembly with zero API key and zero backend calls.
- **BYOK / Mozilla Otari Natural-Language Chat:** Visitors can plug in their own Mozilla Otari or OpenAI-compatible key inside the browser runtime to converse with the 3-agent network directly.
- **Read-Only Cross-Site Action Bridge (`./bridge/action-bridge.html`):** Exposes read-only Wasm checking actions (`check_sample_bundle`, `inspect_bundle_v2`, `run_conformance_suite`, `explain_failure_class`) so peer Open Agentic Web sites can check QorHub receipts client-side.

## Open-Source Community Tools

This site is powered by the public [ConWan30/qorhub](https://github.com/ConWan30/qorhub) repository:
- `qor-verify-wasm` — Rust-to-Wasm post-quantum ML-DSA-65 + Ed25519 receipt checker
- `qor-inspector-mcp` — Local stdio MCP server for agent receipt inspection
- `qorhub-check.html` — Single-file offline HTML receipt checker

## Local Verification

```bash
# Serve locally and run Cognizant's official conformance script
python3 -m http.server 8088
node /path/to/agentic-web/conformance/check_site.mjs http://127.0.0.1:8088/ --local-site
```

## License

Dual-licensed under **MIT OR Apache-2.0** (see `LICENSE-MIT` and `LICENSE-APACHE`).
The browser runtime in `runtime/` is adapted from Cognizant AI Labs' Apache-2.0 reference runtime (`runtime/LICENSE.txt`).
