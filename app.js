import {
  getVerifier,
  getKernelMeta,
  checkSampleBundle,
  checkCustomBundle,
  runConformanceSuite,
  explainFailureClass,
} from "./wasm/qor-engine.js";
import { registerActions as registerBridgeActions } from "./bridge/bridge-actions.js";

const $ = (id) => document.getElementById(id);

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// Smoothly animate a glowing SVG packet along an exact curved Bezier path
function fireSignalAlongPath(pathId, circleId, tone, durationMs = 420) {
  const path = $(pathId);
  const dot = $(circleId);
  if (!path || !dot) return;

  dot.classList.remove("tone-pass", "tone-fail");
  if (tone === "pass") dot.classList.add("tone-pass");
  if (tone === "fail") dot.classList.add("tone-fail");

  if (prefersReducedMotion() || typeof path.getTotalLength !== "function") {
    dot.style.opacity = "0";
    return;
  }

  const len = path.getTotalLength();
  const start = performance.now();
  dot.style.opacity = "1";

  const frame = (now) => {
    const rawT = Math.min(1, (now - start) / durationMs);
    // Ease out cubic
    const t = 1 - Math.pow(1 - rawT, 3);
    const pt = path.getPointAtLength(len * t);
    dot.setAttribute("cx", pt.x.toFixed(1));
    dot.setAttribute("cy", pt.y.toFixed(1));
    if (rawT < 1) {
      window.requestAnimationFrame(frame);
    } else {
      dot.style.opacity = "0";
    }
  };
  window.requestAnimationFrame(frame);
}

// Build the 34 visual vector cells
function initSweepCells() {
  const host = $("sweep-cells");
  if (!host || host.children.length > 0) return;
  for (let i = 0; i < 34; i += 1) {
    const cell = document.createElement("div");
    cell.className = "sweep-cell";
    cell.title = "Conformance vector #" + (i + 1);
    host.appendChild(cell);
  }
}

function animateConformanceSweep(passedCount) {
  const wrap = $("conformance-sweep-wrap");
  const countEl = $("sweep-count");
  const cells = Array.from(document.querySelectorAll("#sweep-cells .sweep-cell"));
  if (!wrap || !cells.length) return;
  wrap.hidden = false;
  cells.forEach((c) => c.classList.remove("lit"));
  countEl.textContent = "0 / 34";

  if (prefersReducedMotion()) {
    for (let i = 0; i < Math.min(passedCount, cells.length); i += 1) {
      cells[i].classList.add("lit");
    }
    countEl.textContent = passedCount + " / 34 PASS";
    return;
  }

  let idx = 0;
  const tick = () => {
    if (idx >= Math.min(passedCount, cells.length)) {
      countEl.textContent = passedCount + " / 34 PASS";
      return;
    }
    cells[idx].classList.add("lit");
    idx += 1;
    countEl.textContent = idx + " / 34";
    window.setTimeout(tick, 14);
  };
  tick();
}

// Animate the 3-agent curved SVG pipeline and morphing verdict seal
function animatePipeline(nodes, payload) {
  const tone = payload && payload.pass ? "pass" : "fail";
  const allNodes = ["front_desk", "receipt_checker", "policy_advisor"];
  allNodes.forEach((n) => {
    const el = $("node-" + n);
    if (el) el.setAttribute("data-state", "idle");
  });

  ["rail-1-active", "rail-2-active", "rail-3-active", "rail-4-active"].forEach((id) => {
    const el = $(id);
    if (el) el.classList.remove("lit", "tone-pass", "tone-fail");
  });

  const setNode = (name, state) => {
    const el = $("node-" + name);
    if (el) el.setAttribute("data-state", state);
  };

  const lightRail = (id, t) => {
    const el = $(id);
    if (!el) return;
    el.classList.add("lit");
    if (t === "pass") el.classList.add("tone-pass");
    if (t === "fail") el.classList.add("tone-fail");
  };

  // Stage 1: Front Desk receives and routes
  setNode("front_desk", "active");
  lightRail("rail-1-active", "");
  fireSignalAlongPath("rail-1", "sig-1", "", 300);

  // Stage 2: Receipt Checker executes Wasm
  window.setTimeout(() => {
    setNode("front_desk", tone);
    if (nodes.includes("receipt_checker")) {
      setNode("receipt_checker", "active");
      lightRail("rail-3-active", tone);
      fireSignalAlongPath("rail-3", "sig-3", tone, 360);
    }
    if (nodes.includes("policy_advisor")) {
      lightRail("rail-2-active", tone);
      fireSignalAlongPath("rail-2", "sig-2", tone, 320);
    }
  }, 150);

  // Stage 3: Policy Advisor + Verdict Seal stamps
  window.setTimeout(() => {
    if (nodes.includes("receipt_checker")) setNode("receipt_checker", tone);
    if (nodes.includes("policy_advisor")) {
      setNode("policy_advisor", tone);
      lightRail("rail-4-active", tone);
      fireSignalAlongPath("rail-4", "sig-4", tone, 260);
    }

    const seal = $("verdict-seal");
    const sealText = $("seal-status-text");
    const sealSub = $("seal-sub-text");
    const latencyEl = $("pipeline-latency");
    const dotEl = $("instrument-dot");

    if (seal) {
      seal.setAttribute("data-tone", "idle");
      void seal.getBoundingClientRect();
      seal.setAttribute("data-tone", tone);
    }
    if (dotEl) dotEl.setAttribute("data-tone", tone);
    if (sealText) sealText.textContent = tone === "pass" ? "PASS" : "FAIL CLOSED";
    if (sealSub) {
      const mapSub = {
        CRYPTOGRAPHIC_CHAIN_VALID_UNANCHORED: "ML-DSA-65 + Ed25519",
        CONFORMANCE_34_OF_34: "34 / 34 VECTORS",
        FAIL_SOD_VIOLATION: "HEAD_SHA_MISMATCH",
        DUAL_PIN_REQUIRED: "POLICY PIN REQUIRED",
      };
      const rawCode = String((payload && payload.code) || (tone === "pass" ? "VALID" : "REJECTED"));
      const clean = mapSub[rawCode] || (rawCode.length > 20 ? rawCode.slice(0, 19) + "…" : rawCode);
      sealSub.textContent = clean;
    }
    if (latencyEl && payload && typeof payload.elapsedMs === "number") {
      latencyEl.textContent = (tone === "pass" ? "PASS · " : "FAIL · ") + payload.elapsedMs.toFixed(2) + " ms";
    }
  }, 360);
}

function renderResult(payload) {
  const card = $("result-card");
  const badge = $("result-badge");
  const title = $("result-title");
  const code = $("result-code");
  const explanation = $("result-explanation");
  const remediation = $("result-remediation");
  const latency = $("result-latency");
  const jsonEl = $("result-json");

  const tone = payload.pass ? "pass" : "fail";
  if (card) card.setAttribute("data-tone", tone);
  if (badge) badge.textContent = payload.pass ? "PASS" : "FAIL";
  if (title) title.textContent = payload.scenarioLabel || payload.label || "Check Result";
  if (code) code.textContent = payload.code || payload.verdict || "";
  if (explanation) explanation.textContent = payload.explanation || "";
  if (remediation) remediation.textContent = payload.remediation || "";
  if (latency) latency.textContent = (payload.elapsedMs || 0).toFixed(2) + " ms";
  if (jsonEl) jsonEl.textContent = JSON.stringify(payload, null, 2);
}

function setActiveScenarioCard(scenario) {
  document.querySelectorAll(".scenario-card").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.scenario === scenario);
  });
}

function runScenario(scenario) {
  setActiveScenarioCard(scenario);
  const sweepWrap = $("conformance-sweep-wrap");
  if (scenario === "conformance") {
    const res = runConformanceSuite();
    renderResult(res);
    animateConformanceSweep(res.passed || 0);
    return res;
  }
  if (sweepWrap) sweepWrap.hidden = true;
  const res = checkSampleBundle(scenario);
  renderResult(res);
  return res;
}

window.addEventListener("qor:pipeline-event", (ev) => {
  const detail = ev.detail || {};
  if (detail.payload) {
    animatePipeline(detail.nodes || ["front_desk", "receipt_checker"], detail.payload);
  }
});

function initWorkbench() {
  initSweepCells();
  try {
    getVerifier();
    const meta = getKernelMeta();
    const shortHash = String(meta.wasmSha256).slice(0, 16) + "…";
    if ($("wasm-pill")) $("wasm-pill").textContent = "Wasm: " + shortHash;
    if ($("stage-wasm-hash")) $("stage-wasm-hash").textContent = "sha256: " + String(meta.wasmSha256).slice(0, 18) + "…";
  } catch (err) {
    if ($("wasm-pill")) $("wasm-pill").textContent = "Wasm Error: " + err.message;
  }

  document.querySelectorAll(".scenario-card").forEach((btn) => {
    btn.addEventListener("click", () => runScenario(btn.dataset.scenario));
  });

  // Make pipeline SVG nodes interactive too
  const nodeFront = $("node-front_desk");
  const nodeChecker = $("node-receipt_checker");
  const nodeAdvisor = $("node-policy_advisor");
  if (nodeFront) nodeFront.addEventListener("click", () => runScenario("pass"));
  if (nodeChecker) nodeChecker.addEventListener("click", () => runScenario("conformance"));
  if (nodeAdvisor) nodeAdvisor.addEventListener("click", () => runScenario("mutated_head"));

  if ($("hero-run-pass")) {
    $("hero-run-pass").addEventListener("click", () => {
      runScenario("pass");
      $("workbench").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  if ($("hero-run-conformance")) {
    $("hero-run-conformance").addEventListener("click", () => {
      runScenario("conformance");
      $("workbench").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const fillSampleCustom = () => {
    const meta = getKernelMeta();
    $("custom-bundle-json").value = globalThis.QOR_BUNDLE_V2 || "";
    $("custom-head-sha").value = meta.sampleHeadSha || "";
    $("custom-tree-sha").value = meta.sampleTreeSha || "";
    $("custom-policy-json").value = meta.samplePolicy || "";
  };

  if ($("load-sample-into-custom")) {
    $("load-sample-into-custom").addEventListener("click", fillSampleCustom);
  }

  if ($("run-custom-bundle")) {
    $("run-custom-bundle").addEventListener("click", () => {
      setActiveScenarioCard("");
      if ($("conformance-sweep-wrap")) $("conformance-sweep-wrap").hidden = true;
      const res = checkCustomBundle({
        bundleJson: $("custom-bundle-json").value,
        headSha: $("custom-head-sha").value,
        treeSha256: $("custom-tree-sha").value,
        policyJson: $("custom-policy-json").value,
      });
      renderResult(res);
      $("result-card").scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  const dropzone = $("dropzone");
  const fileInput = $("bundle-file-input");
  if (dropzone && fileInput) {
    const loadFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $("custom-bundle-json").value = String(reader.result || "");
        try {
          const parsed = JSON.parse($("custom-bundle-json").value);
          if (parsed && typeof parsed.head_sha === "string" && !$("custom-head-sha").value) {
            $("custom-head-sha").value = parsed.head_sha;
          }
        } catch (_) {
          // Leave raw text for fail-closed Wasm check
        }
      };
      reader.readAsText(file);
    };

    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener("change", () => loadFile(fileInput.files && fileInput.files[0]));
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("is-dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("is-dragover");
      loadFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });
  }

  if ($("run-local-demo-turn")) {
    $("run-local-demo-turn").addEventListener("click", () => {
      const card = $("demo-trace-card");
      const list = $("demo-trace-list");
      card.hidden = false;
      list.innerHTML = "";
      const appendStep = (text) => {
        const li = document.createElement("li");
        li.textContent = text;
        list.appendChild(li);
      };

      appendStep("1. front_desk received visitor request: 'Check mutated head SHA bundle and explain how to fix it.'");
      window.setTimeout(() => {
        const check = checkSampleBundle("mutated_head");
        renderResult(check);
        appendStep(
          "2. receipt_checker called website_check_sample_bundle({ scenario: 'mutated_head' }) -> " +
            check.code +
            " in " +
            check.elapsedMs.toFixed(2) +
            " ms."
        );
        window.setTimeout(() => {
          const advice = explainFailureClass("HEAD_SHA_MISMATCH");
          appendStep(
            "3. policy_advisor called website_explain_failure_class({ code: 'HEAD_SHA_MISMATCH' }) -> " +
              advice.remediation
          );
        }, 380);
      }, 260);
    });
  }

  if ($("close-demo-trace")) {
    $("close-demo-trace").addEventListener("click", () => {
      $("demo-trace-card").hidden = true;
    });
  }

  const bridgeRegistry = new Map();
  registerBridgeActions({
    register(def) {
      bridgeRegistry.set(def.name, def);
    },
  });

  if ($("test-bridge-btn")) {
    $("test-bridge-btn").addEventListener("click", async () => {
      const sel = $("bridge-action-select").value;
      const [name, arg] = sel.split(":");
      const def = bridgeRegistry.get(name);
      if (!def) return;
      const t0 = performance.now();
      let args = {};
      if (name === "check_sample_bundle") args = { scenario: arg || "pass" };
      if (name === "explain_failure_class") args = { code: arg || "FAIL_SOD_VIOLATION" };
      const result = await def.execute(args);
      const ms = (performance.now() - t0).toFixed(2);
      $("bridge-latency").textContent = ms + " ms";
      $("bridge-output").textContent = JSON.stringify(
        {
          bridge: "./bridge/action-bridge.html",
          action: name,
          effect: def.effect,
          callerOrigins: def.callerOrigins,
          elapsedMs: Number(ms),
          result,
        },
        null,
        2
      );
    });
  }

  const openDrawer = () => {
    $("byok-backdrop").hidden = false;
    $("byok-drawer").classList.add("is-open");
    $("byok-drawer").setAttribute("aria-hidden", "false");
  };
  const closeDrawer = () => {
    $("byok-backdrop").hidden = true;
    $("byok-drawer").classList.remove("is-open");
    $("byok-drawer").setAttribute("aria-hidden", "true");
  };

  if ($("open-byok-drawer")) $("open-byok-drawer").addEventListener("click", openDrawer);
  if ($("close-byok-drawer")) $("close-byok-drawer").addEventListener("click", closeDrawer);
  if ($("byok-backdrop")) $("byok-backdrop").addEventListener("click", closeDrawer);
  if ($("drawer-jump-chat")) $("drawer-jump-chat").addEventListener("click", closeDrawer);

  runScenario("pass");
}

async function bootAgentRuntime() {
  const statusEl = $("assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    if (statusEl) {
      statusEl.textContent = "3-Agent Runtime Ready (BYOK / Otari)";
    }
    return booted.engine;
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = "Runtime notice: " + (err && err.message ? err.message : String(err));
    }
    return null;
  }
}

initWorkbench();
bootAgentRuntime();
