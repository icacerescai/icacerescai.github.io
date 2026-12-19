// Proves that the cards stay rigid: node tools/check-cards.mjs [folder of the page, cartas by default] [picture.png]
// It swaps each layer for a sheet of dots, tilts the card to its limits, finds the dots in the picture, undoes the turn of the card
// and asks whether every dot moved by exactly the same amount. It also asks whether the four edges are straight lines.
import { spawn } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http";
const [folder = "cartas", picture] = process.argv.slice(2), LIMIT = .002; // card widths: about half a pixel on a phone
const TYPE = { ".html": "text/html; charset=utf-8", ".webp": "image/webp", ".woff2": "font/woff2", ".png": "image/png", ".ico": "image/x-icon" };
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const server = http.createServer((q, r) => {
  let f = path.join(process.cwd(), path.normalize(decodeURIComponent(new URL(q.url, "http://x").pathname))); if (f.endsWith(path.sep)) f += "index.html";
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPE[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : d); });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cards-")), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ["--headless=new", "--use-angle=d3d11", "--force_low_power_gpu", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--no-first-run", "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore", windowsHide: true });
let code = 1;
try {
  const file = path.join(profile, "DevToolsActivePort"); while (!fs.existsSync(file) || !fs.readFileSync(file, "utf8").includes("\n")) await wait(100);
  const tab = (await (await fetch(`http://127.0.0.1:${fs.readFileSync(file, "utf8").split("\n")[0]}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r); let n = 0; const asked = {};
  ws.onmessage = (e) => { const m = JSON.parse(e.data); asked[m.id]?.(m); };
  const send = (method, params = {}) => new Promise((r) => { asked[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (x) => { const r = (await send("Runtime.evaluate", { expression: x, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/${folder}/` });
  for (let i = 0; !await run("typeof cards !== 'undefined' && cards.every((c) => c.ready)").catch(() => 0); i++) { if (i > 300) throw new Error("the cards did not load"); await wait(100); }
  const out = await run(`(${inPage})(${LIMIT}, ${!!picture})`);
  console.log(out.lines.join("\n")); if (picture) fs.writeFileSync(picture, Buffer.from(out.png.split(",")[1], "base64")); code = out.bad ? 1 : 0;
  await Promise.race([send("Browser.close"), wait(1500)]);
} catch (e) { console.error(e.message); } finally { chrome.kill(); server.close(); }
process.exit(code);

function inPage(LIMIT, wantPicture) {
  cancelAnimationFrame(raf); raf = 1; quality = 0;
  const side = 900; stage.width = W = side; stage.height = H = 1160; S = 620; ox = oy = 0;
  const [B, A] = typeof TILT === "object" ? TILT : [.355, .51]; // the farthest that a card turns: up and down, side to side
  const poses = { "side to side -": [0, -A], "side to side +": [0, A], "up": [B, 0], "down": [-B, 0], "corner": [B * .71, A * .71], "other corner": [-B * .71, -A * .71] };
  const start = () => { gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
  const pixels = () => { const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
  if (gl.isContextLost()) throw new Error("the browser lost its graphics: run it again");
  const lines = []; let bad = 0, png;
  if (wantPicture) {
    const sheet = document.createElement("canvas"), g = sheet.getContext("2d"), all = [[0, 0], ...Object.values(poses)]; sheet.width = 360 * all.length; sheet.height = 464 * 2; g.fillStyle = "#F4F6F8"; g.fillRect(0, 0, 9999, 9999);
    cards.forEach((c, j) => all.forEach(([x, y], i) => { start(); card(c, { x: 0, y: 0, s: 1, R: rot(x, y, 0) }, 0, 1); g.drawImage(stage, 360 * i, 464 * j, 360, 464); })); png = sheet.toDataURL("image/png");
  }
  // dots out of line, so that no two groups of them look the same
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sheetOf = (marks, w, h, ground, round) => { const cv = document.createElement("canvas"), g = cv.getContext("2d"); cv.width = w; cv.height = h; if (ground) { g.fillStyle = ground; g.fillRect(0, 0, w, h); }
    g.fillStyle = "#00FF00"; for (const [x, y] of marks) { g.beginPath(); g.ellipse(x * w, y * h, round[0] * w, round[1] * h, 0, 0, 7); g.fill(); } return texture(cv); };
  const none = texture({ width: 1, height: 1, data: new Uint8Array(4) }), black = texture({ width: 1, height: 1, data: new Uint8Array([0, 0, 0, 255]) });
  petals = () => {}; // loose pieces, not part of a layer
  const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const c of cards) for (const layer of ["city", "floor", "middle", "near", "character"]) {
    const full = 1.16, [bx, by, bw, bh] = layer === "character" ? c.box : [-full / 2, full * .7, full, full * 1.4], r = layer === "floor" ? .009 : .013, file = layer === "city" || layer === "floor" ? "far" : layer;
    const edge = typeof EDGE === "number" ? EDGE : -.5253, zoom = layer === "city" && typeof ZOOM === "number" ? ZOOM : 1, marks = [];
    const [cols, rows, y0, y1] = layer === "city" ? [6, 7, 0, (by - edge - .03) / bh] : layer === "floor" ? [12, 2, (by - edge + .05) / bh, (by + .70) / bh] : [6, 8, 0, 1];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) marks.push([(i + .5 + (rnd() - .5) * .45) / cols, y0 + (y1 - y0) * (j + .5 + (rnd() - .5) * .3) / rows]);
    c.tex = { far: black, middle: none, near: none, character: none, shine: black, metal: black, [file]: sheetOf(marks, 1160, 1624, file === "far" ? "#000" : "", [r / bw, r / bh]) }; c.text = none; c.feet = [[9, 9, .1], [9, 9, .1]]; // and no shadow under the shoes
    const at = marks.map(([x, y]) => [bx + x * bw, by - y * bh]).map(([x, y]) => [x * zoom, edge + (y - edge) * zoom]);
    let worst = 0, where = "", least = 99, slide = 0;
    for (const [name, [x, y]] of Object.entries(poses)) {
      const R = rot(x, y, 0); start(); card(c, { x: 0, y: 0, s: 1, R }, 0, 1); const p = pixels(), seen = new Uint8Array(W * H), spots = [];
      const on = (i) => p[i * 4 + 1] - p[i * 4] > 90 && p[i * 4 + 1] - p[i * 4 + 2] > 90;
      for (let i = 0; i < W * H; i++) if (!seen[i] && on(i)) {
        const q = [i]; seen[i] = 1; let sx = 0, sy = 0, k = 0;
        while (q.length) { const m = q.pop(), mx = m % W, my = m / W | 0; sx += mx + .5; sy += my + .5; k++; for (const o of [m - 1, m + 1, m - W, m + W]) if (o >= 0 && o < W * H && !seen[o] && on(o)) { seen[o] = 1; q.push(o); } }
        if (k > 20) spots.push([sx / k, sy / k, k]);
      }
      const all = spots.map(([px, py, area]) => { // the turn of the card, undone
        const u = (px - W / 2) / (S * CAM), v = (py - H / 2) / (S * CAM), a = R[0] + u * R[6], b = R[1] + u * R[7], d = R[3] + v * R[6], e = R[4] + v * R[7], k = a * e - b * d; const cx = (u * CAM * e - b * v * CAM) / k, cy = (a * v * CAM - d * u * CAM) / k; return [cx, cy, area * (1 - (R[6] * cx + R[7] * cy) / CAM) ** 3]; }).filter(([a, b]) => Math.abs(a) < .455 && (layer === "floor" ? b < edge - .035 && b > -.665 : Math.abs(b) < .655)); // the frame has green of its own, and the city has a floor too, behind the near one
      const usual = middle(all.map((s) => s[2])), found = all.filter((s) => Math.abs(s[2] / usual - 1) < .07); // whole dots only: the horizon may hide a part of some
      let best = [], loose = 9;
      for (const f of found) for (const m of at) { const tx = f[0] - m[0], ty = f[1] - m[1]; if (Math.hypot(tx, ty) > .5) continue; const pairs = []; for (const g of found) for (const k of at) if (Math.hypot(g[0] - k[0] - tx, g[1] - k[1] - ty) < .035) pairs.push([g[0] - k[0], g[1] - k[1]]); const far = Math.max(...pairs.map((b) => Math.hypot(b[0] - tx, b[1] - ty))); if (pairs.length > best.length || pairs.length === best.length && far < loose) { best = pairs; loose = far; } } // the most dots; if equal, the closest
      const mx = best.reduce((t, b) => t + b[0], 0) / best.length, my = best.reduce((t, b) => t + b[1], 0) / best.length, off = Math.max(...best.map((b) => Math.hypot(b[0] - mx, b[1] - my))) + (best.length < found.length * .9 ? 1 : 0);
      least = Math.min(least, best.length); slide = Math.max(slide, Math.hypot(mx, my)); if (!(off <= worst)) { worst = off; where = name; }
    }
    const ok = worst <= LIMIT && least >= 6; if (!ok) bad++;
    lines.push((ok ? "ok   " : "BENT ") + c.id.padEnd(6) + layer.padEnd(10) + ("slides up to " + slide.toFixed(3)).padEnd(22) + (worst >= 1 ? "its dots do not move together" : "leaves its shape by " + worst.toFixed(4)) + " card widths, " + where + ", at least " + least + " dots");
  }
  for (const c of cards.slice(0, 1)) { // straight edges
    c.tex = { far: black, middle: none, near: none, character: none, shine: black, metal: black }; let worst = 0;
    for (const [x, y] of Object.values(poses)) {
      start(); card(c, { x: 0, y: 0, s: 1, R: rot(x, y, 0) }, 0, 1); const p = pixels(), a = (i, j) => p[(j * W + i) * 4 + 3] / 255, sides = [[], [], [], []];
      const cross = (f, n) => { let k = 0; while (k < n && f(k) < .5) k++; return k - (f(k) - .5) / Math.max(f(k) - f(k - 1), .01); };
      for (let j = H * .3 | 0; j < H * .7; j += 4) { sides[0].push([j, cross((k) => a(k, j), W)]); sides[1].push([j, cross((k) => a(W - 1 - k, j), W)]); }
      for (let i = W * .35 | 0; i < W * .65; i += 4) { sides[2].push([i, cross((k) => a(i, k), H)]); sides[3].push([i, cross((k) => a(i, H - 1 - k), H)]); }
      for (const s of sides) { const n = s.length, mx = s.reduce((t, q) => t + q[0], 0) / n, my = s.reduce((t, q) => t + q[1], 0) / n, k = s.reduce((t, q) => t + (q[0] - mx) * (q[1] - my), 0) / s.reduce((t, q) => t + (q[0] - mx) ** 2, 0); worst = Math.max(worst, ...s.map((q) => Math.abs(q[1] - my - k * (q[0] - mx)) / S)); }
    }
    if (worst > LIMIT) bad++; lines.push((worst > LIMIT ? "BENT " : "ok   ") + "the four edges leave a straight line by " + worst.toFixed(4) + " card widths");
  }
  lines.push(bad ? bad + " BENT" : "Every layer keeps its shape."); return { lines, bad, png };
}
