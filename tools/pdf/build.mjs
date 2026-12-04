// cpp/ の自作ライブラリを、ドキュメント(.md) + ソースコード(.hpp) の順で1つのPDFにまとめる。
// 並び順は cpp/README.md に従う。python/・vendor/ は第三者コードなので含めない。
//
// 使い方（リポジトリルートで）:
//   npm --prefix tools/pdf run setup   # 初回のみ
//   npm --prefix tools/pdf run build   # -> library.pdf
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import MarkdownIt from "markdown-it";
import katex from "katex";
import hljs from "highlight.js";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const CPP = path.join(ROOT, "cpp");
const OUT_PDF = path.resolve(ROOT, process.argv[2] ?? "library.pdf");
const OUT_HTML = OUT_PDF.replace(/\.pdf$/, "") + ".html";

const warnings = [];
const warn = (msg) => warnings.push(msg);
const rel = (p) => path.relative(ROOT, p);

// ---------- Markdown レンダラ ----------

const md = new MarkdownIt({
  html: true,
  linkify: false,
  highlight(code, lang) {
    const l = (lang || "").toLowerCase();
    if (l && hljs.getLanguage(l)) {
      return `<pre class="hljs"><code>${hljs.highlight(code, { language: l, ignoreIllegals: true }).value}</code></pre>`;
    }
    return `<pre class="hljs"><code>${md.utils.escapeHtml(code)}</code></pre>`;
  },
});

// $...$ / $$...$$ を KaTeX で描画する。既存ドキュメントは `$ O(N) $` のように
// 内側に空白を入れているので、一般的なプラグインの「空白不可」ルールは使わない。
// コードスパン内の $ は backtick ルールが先に消費するので影響しない。
md.inline.ruler.after("escape", "math", (state, silent) => {
  const src = state.src;
  let pos = state.pos;
  if (src[pos] !== "$") return false;
  const display = src[pos + 1] === "$";
  const open = display ? 2 : 1;
  const close = src.indexOf(display ? "$$" : "$", pos + open);
  if (close < 0) return false;
  const body = src.slice(pos + open, close);
  if (!body.trim() || body.includes("\n\n")) return false;
  if (!silent) {
    const token = state.push("math", "", 0);
    token.content = body.trim();
    token.meta = { display };
  }
  state.pos = close + open;
  return true;
});
md.renderer.rules.math = (tokens, idx) => {
  const { content, meta } = tokens[idx];
  try {
    return katex.renderToString(content, { displayMode: meta.display, throwOnError: true });
  } catch (e) {
    warn(`KaTeX エラー: ${content} (${e.message})`);
    return `<code>${md.utils.escapeHtml(content)}</code>`;
  }
};

// PDF 内ではリポジトリ内リンクが機能しないので、テキストだけ残す
md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
  const href = tokens[idx].attrGet("href") || "";
  if (/^https?:/.test(href)) return self.renderToken(tokens, idx, opts);
  tokens[idx].meta = { stripped: true };
  return "";
};
md.renderer.rules.link_close = (tokens, idx, opts, env, self) => {
  // 対応する link_open を探す
  let depth = 0;
  for (let i = idx - 1; i >= 0; i--) {
    if (tokens[i].type === "link_close") depth++;
    if (tokens[i].type === "link_open") {
      if (depth === 0) return tokens[i].meta?.stripped ? "" : self.renderToken(tokens, idx, opts);
      depth--;
    }
  }
  return self.renderToken(tokens, idx, opts);
};

// ---------- ライブラリ一覧の収集 ----------

function parseFrontMatter(text) {
  const m = text.match(/^﻿?\s*---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return { meta, body: text.slice(m[0].length) };
}

function loadEntry(mdPath) {
  const { meta, body } = parseFrontMatter(fs.readFileSync(mdPath, "utf8"));
  let hppPath = null;
  if (meta.documentation_of) {
    hppPath = path.resolve(path.dirname(mdPath), meta.documentation_of);
    if (!fs.existsSync(hppPath)) {
      warn(`${rel(mdPath)}: documentation_of の ${meta.documentation_of} が存在しない`);
      hppPath = null;
    }
  } else {
    warn(`${rel(mdPath)}: documentation_of がない（ソースは載せない）`);
  }
  return { mdPath, hppPath, title: meta.title || path.basename(mdPath, ".md"), body };
}

// cpp/README.md の "## Category" と "- [Name](./dir/file.md)" から順序を決める
function collect() {
  const categories = [];
  let cur = null;
  for (const line of fs.readFileSync(path.join(CPP, "README.md"), "utf8").split(/\r?\n/)) {
    const h = line.match(/^##\s+(.+)$/);
    if (h) {
      cur = { name: h[1].trim(), dir: null, entries: [] };
      categories.push(cur);
      continue;
    }
    const l = line.match(/^\s*[-*]\s+\[[^\]]*\]\((\.\/[^)]+\.md)\)/);
    if (l && cur) {
      const p = path.resolve(CPP, l[1]);
      if (!fs.existsSync(p)) { warn(`cpp/README.md: ${l[1]} が存在しない`); continue; }
      cur.dir ??= path.dirname(p);
      cur.entries.push(loadEntry(p));
    }
  }

  // README に載っていない .md / .md のない .hpp を拾う（ドキュメント同期漏れの検出も兼ねる）
  const listedMd = new Set(categories.flatMap((c) => c.entries.map((e) => e.mdPath)));
  const documentedHpp = new Set();
  for (const dirent of fs.readdirSync(CPP, { withFileTypes: true })) {
    if (!dirent.isDirectory()) continue;
    const dir = path.join(CPP, dirent.name);
    let cat = categories.find((c) => c.dir === dir);
    if (!cat) {
      cat = { name: dirent.name, dir, entries: [] };
      categories.push(cat);
    }
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      if (f.endsWith(".md") && f !== "README.md") {
        const { meta } = parseFrontMatter(fs.readFileSync(p, "utf8"));
        if (meta.documentation_of) documentedHpp.add(path.resolve(dir, meta.documentation_of));
        if (!listedMd.has(p)) {
          warn(`cpp/README.md に未掲載: ${rel(p)}（末尾に追加して出力）`);
          cat.entries.push(loadEntry(p));
        }
      }
    }
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      if (f.endsWith(".hpp") && !documentedHpp.has(p)) {
        warn(`ドキュメントのない .hpp: ${rel(p)}（ソースのみ出力）`);
        cat.entries.push({ mdPath: null, hppPath: p, title: f, body: "" });
      }
    }
  }
  return categories.filter((c) => c.entries.length > 0);
}

// ---------- HTML 組み立て ----------

const esc = (s) => md.utils.escapeHtml(s);
const slug = (s) => s.replace(/[^\w]+/g, "-");

function renderEntry(e) {
  const id = slug(rel(e.hppPath ?? e.mdPath));
  const file = e.hppPath ? path.basename(e.hppPath) : path.basename(e.mdPath);
  let html = `<section class="entry" id="${id}">`;
  html += `<div class="file-name">${esc(rel(e.hppPath ?? e.mdPath))}</div>`;
  if (e.body.trim()) html += `<div class="doc">${md.render(e.body)}</div>`;
  else html += `<h2>${esc(file)}</h2>`;
  if (e.hppPath) {
    const code = fs.readFileSync(e.hppPath, "utf8").replace(/\s+$/, "");
    html += `<h3 class="src-title">ソースコード <span>${esc(file)}</span></h3>`;
    html += `<pre class="hljs src"><code>${hljs.highlight(code, { language: "cpp", ignoreIllegals: true }).value}</code></pre>`;
  }
  return html + "</section>";
}

function buildHtml(categories) {
  const katexDir = path.dirname(require.resolve("katex/dist/katex.min.css"));
  const katexCss = fs
    .readFileSync(path.join(katexDir, "katex.min.css"), "utf8")
    .replace(/url\(fonts\//g, `url(${pathToFileURL(katexDir).href}/fonts/`);
  const hljsCss = fs.readFileSync(require.resolve("highlight.js/styles/github.css"), "utf8");
  const style = fs.readFileSync(path.join(HERE, "style.css"), "utf8");

  const date = new Date().toISOString().slice(0, 10);
  let toc = `<nav class="toc"><h1>目次</h1>`;
  let body = "";
  for (const c of categories) {
    const cid = "cat-" + slug(c.name);
    toc += `<h2><a href="#${cid}">${esc(c.name)}</a></h2><ul>`;
    body += `<h1 class="category" id="${cid}">${esc(c.name)}</h1>`;
    for (const e of c.entries) {
      const id = slug(rel(e.hppPath ?? e.mdPath));
      toc += `<li><a href="#${id}">${esc(e.title)}</a> <span class="toc-file">${esc(path.basename(e.hppPath ?? e.mdPath))}</span></li>`;
      body += renderEntry(e);
    }
    toc += `</ul>`;
  }
  toc += `</nav>`;

  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>C++ Library</title>
<style>${katexCss}</style><style>${hljsCss}</style><style>${style}</style></head>
<body><header class="cover"><div class="cover-title">C++ Library</div><div class="cover-date">${date}</div></header>
${toc}${body}</body></html>`;
}

// ---------- main ----------

const categories = collect();
const html = buildHtml(categories);
fs.writeFileSync(OUT_HTML, html);

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(OUT_HTML).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: OUT_PDF,
    format: "A4",
    printBackground: true,
    margin: { top: "16mm", bottom: "16mm", left: "14mm", right: "14mm" },
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="font-size:8px;width:100%;text-align:center;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
  });
} finally {
  await browser.close();
}

const n = categories.reduce((s, c) => s + c.entries.length, 0);
console.log(`${rel(OUT_PDF)}: ${categories.length} カテゴリ / ${n} ライブラリ`);
for (const w of warnings) console.warn("warning: " + w);
