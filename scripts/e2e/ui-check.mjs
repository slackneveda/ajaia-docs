// Headless Chrome UI check over the DevTools protocol (no dependencies; Node 22+ for global WebSocket).
// Usage (server running, demo data seeded with seed-demo.sh):
//   node scripts/e2e/ui-check.mjs <baseUrl> <screenshotDir> <q1Id> <hiringPlanId>
// Set CHROME_PATH if Chrome is not at the default Windows location.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [BASE, OUT, Q1, HIRING] = process.argv.slice(2);
const PROFILE = path.join(os.tmpdir(), "ajaia-ui-check-profile");
mkdirSync(OUT, { recursive: true });

const chrome = spawn(process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${PROFILE}`,
  "--window-size=1440,900", "--hide-scrollbars", "--no-first-run", "--disable-extensions", "about:blank",
], { stdio: "ignore" });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 60 && !ws; i++) {
  try {
    const list = await (await fetch("http://127.0.0.1:9333/json/list")).json();
    const page = list.find((t) => t.type === "page");
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch {}
  if (!ws) await wait(500);
}
await new Promise((r) => ws.addEventListener("open", r));

let id = 0;
const pending = new Map();
const problems = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    problems.push("EXCEPTION: " + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text));
  } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(msg.params.type)) {
    problems.push(`console.${msg.params.type}: ` + msg.params.args.map((a) => a.value ?? a.description).join(" "));
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("eval failed: " + expr.slice(0, 80) + " :: " + r.exceptionDetails.exception?.description);
  return r.result.value;
};
const waitFor = async (expr, label, timeout = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await evaluate(`!!(${expr})`).catch(() => false)) return;
    await wait(250);
  }
  throw new Error("Timed out waiting for: " + label);
};
const goto = async (url) => {
  await send("Page.navigate", { url: BASE + url });
  await waitFor("document.readyState === 'complete'", "load " + url);
};
const shot = async (name) => {
  await wait(400);
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(path.join(OUT, name), Buffer.from(data, "base64"));
  console.log("  screenshot", name);
};
const clickText = (selector, text) =>
  evaluate(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) throw new Error('no element: ${text}'); el.click(); return true; })()`);
const headerText = () => evaluate("document.querySelector('header').innerText");

const results = [];
const step = async (name, fn) => {
  try {
    await fn();
    results.push(["PASS", name]);
    console.log("PASS ", name);
  } catch (e) {
    results.push(["FAIL", name, e.message]);
    console.log("FAIL ", name, "-", e.message);
  }
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.clearBrowserCookies");

await step("login page renders and demo sign-in works", async () => {
  await goto("/login");
  await waitFor("document.body.innerText.includes('Alice Johnson')", "demo users");
  await shot("01-login.png");
  await clickText("button", "Alice Johnson");
  await waitFor("location.pathname === '/documents' && document.body.innerText.includes('Welcome back')", "dashboard");
});

await step("dashboard separates owned and shared documents", async () => {
  await waitFor("document.querySelector('tbody')", "table");
  await shot("02-dashboard.png");
  const all = await evaluate("document.querySelector('tbody').innerText");
  if (!all.includes("Q1 Launch Plan") || !all.includes("Design Review Notes")) throw new Error("missing docs in All");
  await clickText("[role=tab]", "Shared with me");
  await wait(300);
  const shared = await evaluate("document.querySelector('tbody').innerText");
  if (shared.includes("Q1 Launch Plan") || !shared.includes("Hiring Plan 2027") || !shared.includes("Can view")) throw new Error("shared tab wrong: " + shared);
  await shot("03-shared-with-me.png");
  await clickText("[role=tab]", "Owned by me");
  await wait(300);
  const owned = await evaluate("document.querySelector('tbody').innerText");
  if (owned.includes("Hiring Plan 2027") || !owned.includes("Q1 Launch Plan")) throw new Error("owned tab wrong");
});

await step("editor loads with formatting and toolbar", async () => {
  await goto(`/documents/${Q1}`);
  await waitFor("document.querySelector('.ProseMirror h1') && document.querySelector('[role=toolbar]')", "editor");
  const html = await evaluate("document.querySelector('.ProseMirror').innerHTML");
  for (const tag of ["<h2>", "<strong>", "<em>", "<u>", "<ul>", "<ol>", "<blockquote>"]) if (!html.includes(tag)) throw new Error("missing " + tag);
  await shot("04-editor.png");
});

await step("share dialog lists collaborators with roles", async () => {
  await goto(`/documents/${Q1}`);
  await waitFor("document.querySelector('.ProseMirror')", "editor");
  await clickText("header button", "Share");
  await waitFor("document.querySelector('[role=dialog]') && document.querySelector('[role=dialog]').innerText.includes('Carol Nguyen')", "share dialog");
  const t = await evaluate("document.querySelector('[role=dialog]').innerText");
  if (!t.includes("Bob Martinez") || !t.includes("Owner")) throw new Error("dialog content: " + t);
  await shot("05-share-dialog.png");
});

await step("formatting menu + insert-from-file menu present", async () => {
  await evaluate("document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'})), true");
  await wait(200);
  await evaluate("document.querySelector('[aria-label=\"More actions\"]').click(), true");
  await waitFor("document.querySelector('[role=menu]')", "menu");
  const t = await evaluate("document.querySelector('[role=menu]').innerText");
  if (!t.includes("Insert from file") || !t.includes("Markdown") || !t.includes("Delete document")) throw new Error(t);
  await shot("06-editor-menu.png");
});


let NEW_ID;
await step("create blank doc via UI, rename, format, autosave, reload", async () => {
  await goto("/documents");
  await clickText("button", "Blank document");
  await waitFor("location.pathname.startsWith('/documents/') && location.pathname.length > 40 && document.querySelector('.ProseMirror')", "new editor");
  NEW_ID = await evaluate("location.pathname.split('/').pop()");
  await evaluate(`(() => { const i = document.querySelector('input[aria-label="Document title"]'); i.focus(); i.select(); return true; })()`);
  await send("Input.insertText", { text: "Team Retro Notes" });
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await evaluate("document.querySelector('.ProseMirror').focus(), true");
  await send("Input.insertText", { text: "What went well " });
  await evaluate("document.querySelector('[aria-label=\"Bold\"]').click(), true");
  await send("Input.insertText", { text: "shipping on time" });
  await evaluate("document.querySelector('[aria-label=\"Bold\"]').click(), true");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await evaluate("document.querySelector('[aria-label=\"Bulleted list\"]').click(), true");
  await send("Input.insertText", { text: "Clear owner for each doc" });
  await waitFor("document.querySelector('header').innerText.includes('Saved')", "Saved indicator", 15000);
  await goto(`/documents/${NEW_ID}`);
  await waitFor("document.querySelector('.ProseMirror ul')", "editor after reload");
  const html = await evaluate("document.querySelector('.ProseMirror').innerHTML");
  const title = await evaluate("document.querySelector('input[aria-label=\"Document title\"]').value");
  if (title !== "Team Retro Notes") throw new Error("title not persisted: " + title);
  if (!html.includes("<strong>shipping on time</strong>") || !html.includes("<li><p>Clear owner for each doc</p></li>")) throw new Error("content not persisted: " + html);
});

await step("concurrent save shows conflict banner instead of overwriting", async () => {
  // Simulate a collaborator saving first (bumps the version behind this tab's back).
  const v = await evaluate(`fetch('/api/documents/${NEW_ID}').then(r => r.json()).then(j => j.document.version)`);
  await evaluate(`fetch('/api/documents/${NEW_ID}', {method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({content:'<p>Edited elsewhere</p>', baseVersion: ${v}})}).then(r => r.status)`);
  await evaluate("document.querySelector('.ProseMirror').focus(), true");
  await send("Input.insertText", { text: " more" });
  await waitFor("document.body.innerText.includes('Someone else saved changes')", "conflict banner", 15000);
  await shot("09-conflict-banner.png");
  const editable = await evaluate("document.querySelector('.ProseMirror').getAttribute('contenteditable')");
  if (editable !== "false") throw new Error("editor should be locked after a conflict");
  const server = await evaluate(`fetch('/api/documents/${NEW_ID}').then(r => r.json()).then(j => j.document.content)`);
  if (server !== "<p>Edited elsewhere</p>") throw new Error("other user's save was overwritten: " + server);
  await evaluate(`fetch('/api/documents/${NEW_ID}', {method:'DELETE'}).then(r => r.status)`);
});

await step("viewer gets read-only editor", async () => {
  await goto(`/documents/${HIRING}`);
  await waitFor("document.querySelector('.ProseMirror')", "viewer editor");
  const editable = await evaluate("document.querySelector('.ProseMirror').getAttribute('contenteditable')");
  const hasToolbar = await evaluate("!!document.querySelector('[role=toolbar]')");
  const body = await evaluate("document.body.innerText");
  if (editable !== "false" || hasToolbar || !body.includes("view-only access")) throw new Error(`editable=${editable} toolbar=${hasToolbar}`);
  await shot("07-viewer-mode.png");
});

await step("mobile layout renders", async () => {
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await goto("/documents");
  await waitFor("document.querySelector('tbody')", "mobile dashboard");
  const overflow = await evaluate("document.documentElement.scrollWidth > window.innerWidth + 1");
  await shot("08-mobile.png");
  if (overflow) throw new Error("horizontal overflow on mobile");
  await send("Emulation.clearDeviceMetricsOverride");
});

console.log("\nConsole problems:", problems.length ? "\n  " + problems.join("\n  ") : "none");
console.log(`\n${results.filter((r) => r[0] === "PASS").length}/${results.length} UI checks passed`);
ws.close();
chrome.kill();
process.exit(0);
