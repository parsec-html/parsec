// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 James Conway
//
// The npm package as someone installs it: run `./build.sh`, then
// `npm install --no-save ./pkg` and `node --test tests/package.test.mjs`.
// In Node it's the native build when the platform's package is installed
// (bindings/node), else the WebAssembly; CI runs these tests on both,
// choosing with PARSEC_BACKEND=native or wasm.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";

import {
  ByteParser,
  backend,
  pageState,
  parse,
  parseAsync,
  parseBytes,
  parseFragment,
  parseJs,
} from "parsec-web";

test("Node gets the build that loads itself", () => {
  const doc = parse("<ul><li class=hit>one<li>two</ul>");
  const hits = doc.select("li.hit");
  assert.equal(hits.length, 1);
  assert.equal(hits[0].textContent, "one");
  assert.equal(doc.selectFirst("li + li").outerHTML, "<li>two</li>");
  assert.equal(doc.body.firstChild.nodeName, "UL");
  assert.throws(() => doc.select("li["), /expected/);
});

test("the build asked for is the one that loaded", () => {
  assert.ok(["native", "wasm"].includes(backend), backend);
  if (process.env.PARSEC_BACKEND) assert.equal(backend, process.env.PARSEC_BACKEND);
});

test("parseAsync gives what parse gives, off the main thread when native", async () => {
  const page = "<ul>" + "<li class=x>one <b>two</b>".repeat(200_000) + "</ul>";
  let ticks = 0;
  let waiting = true;
  const tick = () => {
    if (!waiting) return;
    ticks++;
    setImmediate(tick);
  };
  setImmediate(tick);
  const doc = await parseAsync(page, { maxDepth: 5 });
  waiting = false;
  assert.equal(doc.select("li.x").length, 200_000);
  assert.equal(doc.selectFirst("li").outerHTML, parse(page, { maxDepth: 5 }).selectFirst("li").outerHTML);
  // The event loop turned while the page parsed on a worker thread; the
  // WebAssembly build parsed it before parseAsync returned.
  if (backend === "native") assert.ok(ticks > 0, `${ticks} turns`);
  const spans = await parseAsync("<p>caf\u00e9</p>", { spans: true });
  assert.deepEqual([spans.selectFirst("p").endSpan.start, spans.selectFirst("p").endSpan.end], [7, 11]);
});

test("free and Symbol.dispose are there on either build", () => {
  const doc = parse("<p>x");
  const p = doc.selectFirst("p");
  for (const o of [doc, p]) {
    assert.equal(typeof o.free, "function");
    assert.equal(typeof o[Symbol.dispose], "function");
  }
  p.free();
  doc[Symbol.dispose]();
});

test("a removed node stays usable, as the DOM's remove() leaves it", () => {
  const doc = parse("<div><p>one <b>two</b></p></div><section></section>");
  const p = doc.selectFirst("p");
  const b = doc.selectFirst("b");
  p.remove();
  assert.equal(doc.selectFirst("div").outerHTML, "<div></div>");
  assert.equal(p.outerHTML, "<p>one <b>two</b></p>");
  assert.ok(b.parentNode.isSameNode(p));
  doc.selectFirst("section").appendChild(p);
  assert.equal(doc.selectFirst("section").textContent, "one two");
});

test("options and fragments", () => {
  const doc = parse("<noscript><p>x</p></noscript>", { scripting: true });
  assert.equal(doc.selectFirst("p"), undefined);
  const deep = parse("<div>".repeat(50), { maxDepth: 5 });
  assert.equal(deep.select("div").length, 50);
  assert.equal(parseFragment("<td>1", "tr").html, "<td>1</td>");
});

test("a step limit throws rather than give part of the answer", () => {
  // A :has() of two compounds over deep nesting costs depth squared.
  const deep = parse("<div>".repeat(3000));
  const hostile = "div:has(span div)";
  assert.throws(() => deep.select(hostile, { maxSteps: 100_000 }), /maxSteps/);
  assert.throws(() => deep.selectFirst(hostile, { maxSteps: 100_000 }), /maxSteps/);
  const outer = deep.selectFirst("div");
  assert.throws(() => outer.matches(hostile, { maxSteps: 100_000 }), /maxSteps/);
  assert.throws(() => deep.select("div", { maxSteps: -1 }), /maxSteps/);
  // A generous one changes nothing.
  const doc = parse("<ul><li class=hit>one<li>two<li class=hit>three</ul>");
  const html = (nodes) => nodes.map((n) => n.outerHTML);
  for (const q of ["li.hit", "ul:has(> .hit)", "li + li", "nope"]) {
    assert.deepEqual(html(doc.select(q, { maxSteps: 1e6 })), html(doc.select(q)));
    assert.equal(doc.selectFirst(q, { maxSteps: 1e6 })?.outerHTML, doc.selectFirst(q)?.outerHTML);
  }
  assert.ok(doc.selectFirst("li").matches(".hit", { maxSteps: 1e6 }));
  assert.ok(doc.selectFirst("li").matches(".hit", {}));
});

test("spans", () => {
  const src = "<p class=x>h\u00e9llo</p>\n<div>x</div>";
  const doc = parse(src, { spans: true });
  const p = doc.selectFirst("p");
  const text = (s) => src.slice(s.start, s.end);
  assert.equal(text(p.span), "<p class=x>");
  assert.equal(text(p.endSpan), "</p>");
  assert.equal(text(p.attributeSpan("CLASS")), "class=x");
  assert.equal(text(p.firstChild.span), "h\u00e9llo");
  const div = doc.selectFirst("div").span;
  assert.deepEqual([div.line, div.column], [2, 1]);
  assert.equal(doc.body.span, undefined);
  assert.equal(parse(src).selectFirst("p").span, undefined);
});

test("spans slice the string that was parsed, past the BMP too", () => {
  const src = "<p>caf\u00e9</p><b>\u65e5\u672c</b><i title='\u{1F600}'>\u{1F600}x</i>";
  const doc = parse(src, { spans: true });
  const slice = (s) => src.slice(s.start, s.end);
  for (const [tag, start, end] of [["p", "<p>", "</p>"], ["b", "<b>", "</b>"], ["i", "<i title='\u{1F600}'>", "</i>"]]) {
    const n = doc.selectFirst(tag);
    assert.equal(slice(n.span), start);
    assert.equal(slice(n.endSpan), end);
  }
  const i = doc.selectFirst("i");
  assert.equal(slice(i.attributeSpan("title")), "title='\u{1F600}'");
  assert.equal(slice(i.firstChild.span), "\u{1F600}x");
  // The column counts each of the two emoji once, where the index counts
  // each twice.
  assert.equal(i.endSpan.column, i.endSpan.start + 1 - 2);
  const errors = parse("\u{1F600}</b>", { errors: true }).errors;
  assert.equal("\u{1F600}</b>".slice(errors[1].offset), "</b>");
});

test("errors", () => {
  const doc = parse("<p>a\n</b>", { errors: true });
  assert.deepEqual(
    doc.errors.map((e) => [e.code, e.offset, e.line, e.column]),
    [["expected-doctype-but-got-start-tag", 0, 1, 1], ["unexpected-end-tag", 5, 2, 1]],
  );
  assert.deepEqual(parse("</b>").errors, []);
});

test("xpath", () => {
  const doc = parse("<ul id=l><li class=a>one<li>two</ul>");
  const items = doc.xpath("//li");
  assert.deepEqual(items.map((n) => n.textContent), ["one", "two"]);
  assert.deepEqual(doc.xpath("//@id | //@class"), ["l", "a"]);
  assert.equal(doc.xpath("//li/text()")[1].nodeType, 3);
  assert.equal(doc.xpath("count(//li)"), 2);
  // A namespace node is its URI; an HTML element has only xml's.
  assert.deepEqual(doc.xpath("//ul/namespace::*"), ["http://www.w3.org/XML/1998/namespace"]);
  assert.equal(doc.xpath("name(//*[@class])"), "li");
  assert.equal(doc.xpath("boolean(//ul)"), true);
  assert.equal(items[1].xpath("string(preceding-sibling::li)"), "one");
  assert.throws(() => doc.xpath("//li["), /XPath/);
});

test("shadow roots", () => {
  const doc = parse(
    `<product-card><template shadowrootmode="open" shadowrootserializable>` +
      `<h2><slot name="title">Untitled</slot></h2><p class="price">£24</p><slot></slot>` +
      `</template><span slot="title">Steel kettle</span><span>In stock</span></product-card>`,
  );
  const host = doc.selectFirst("product-card");
  assert.equal(doc.selectFirst(".price"), undefined);
  const root = host.shadowRoot;
  assert.equal(root.nodeType, 11);
  assert.equal(root.selectFirst(".price").textContent, "£24");
  assert.equal(root.xpath("string(//p)"), "£24");
  assert.equal(root.host.nodeName, "PRODUCT-CARD");
  assert.equal(host.host, undefined);
  assert.equal(doc.selectFirst("span").shadowRoot, undefined);

  const [named, rest] = root.select("slot");
  assert.deepEqual(named.assignedNodes().map((n) => n.textContent), ["Steel kettle"]);
  assert.deepEqual(rest.assignedNodes().map((n) => n.textContent), ["In stock"]);
  assert.equal(doc.selectFirst("span").assignedSlot.getAttribute("name"), "title");
  const empty = parse(`<x-a><template shadowrootmode="open"><slot>Untitled</slot></template></x-a>`);
  const slot = empty.selectFirst("x-a").shadowRoot.selectFirst("slot");
  assert.deepEqual(slot.assignedNodes(), []);
  assert.deepEqual(slot.assignedNodes({ flatten: true }).map((n) => n.textContent), ["Untitled"]);
  // Options are read for truthiness, as the DOM reads them, from either build.
  assert.equal(slot.assignedNodes({ flatten: 1 }).length, 1);
  assert.deepEqual(slot.assignedNodes({ flatten: null }), []);
  assert.ok(host.getHTML({ serializableShadowRoots: 1 }).startsWith("<template"));

  assert.equal(host.getHTML(), host.innerHTML);
  assert.ok(!host.outerHTML.includes("<template"));
  assert.ok(
    host.getHTML({ serializableShadowRoots: true }).startsWith(
      `<template shadowrootmode="open" shadowrootserializable="">`,
    ),
  );
});

test("xpath variables", () => {
  const doc = parse(`<dl><dt>it's "quoted"</dt><dd>yes</dd><dt>n</dt><dd>2</dd></dl>`);
  // A value with both quote kinds can't be written into the query, only bound.
  const label = `it's "quoted"`;
  assert.equal(doc.xpath("string(//dt[.=$label]/following-sibling::dd[1])", { label }), "yes");
  assert.equal(doc.xpath("count(//dd[. = $n])", { n: 2 }), 1);
  assert.equal(doc.xpath("$on and not($off)", { on: true, off: false }), true);
  const dl = doc.select("dl")[0];
  assert.equal(dl.xpath("string(dt[2])", {}), "n");
  assert.equal(dl.xpath("string(dt[$i])", { i: 1 }), label);
  assert.throws(() => doc.xpath("//li[@x=$y]"), /no value given for \$y/);
  assert.throws(() => doc.xpath("$v", { v: [1] }), /string, a number or a boolean/);
});

test("CommonJS require works too", () => {
  const require = createRequire(import.meta.url);
  const { parse } = require("parsec-web");
  assert.equal(parse("<p>hi").text, "hi");
});

test("the web build runs from bytes", async () => {
  // What a browser or bundler gets, loaded here by hand.
  const url = new URL("../node_modules/parsec-web/parsec_web.js", import.meta.url);
  const web = await import(url.href);
  web.initSync({ module: await readFile(new URL("parsec_web_bg.wasm", url)) });
  assert.equal(web.parse("<b>x</b>").selectFirst("b").innerHTML, "x");
});

test("the types ship with it", async () => {
  const types = await readFile(new URL("../node_modules/parsec-web/parsec_web.d.ts", import.meta.url), "utf8");
  assert.match(types, /export function parse\(html: string, options\?: ParseOptions \| null\): Document;/);
  assert.match(types, /selectFirst\(selector: string, options\?: SelectOptions \| null\): Node \| undefined;/);
  assert.match(types, /export interface SelectOptions \{/);
  assert.match(types, /xpath\(expr: string, variables\?: XPathVariables \| null\): XPathResult;/);
  assert.match(types, /export type XPathVariables = Record<string, string \| number \| boolean>;/);
  assert.match(types, /readonly shadowRoot: Node \| undefined;/);
  assert.match(types, /assignedNodes\(options\?: AssignedNodesOptions \| null\): Node\[\];/);
  assert.match(types, /getHTML\(options\?: GetHTMLOptions \| null\): string;/);
  assert.match(types, /readonly span: Span \| undefined;/);
  assert.match(types, /export function parseBytes\(bytes: Uint8Array \| number\[\], options\?: ByteParseOptions \| null\): Document;/);
  assert.match(types, /export interface ByteParseOptions extends ParseOptions/);
  assert.match(types, /feed\(chunk: Uint8Array \| number\[\]\): void;/);
  assert.match(types, /readonly encodingConfidence: "certain" \| "tentative" \| undefined;/);
  const node = await readFile(new URL("../node_modules/parsec-web/index.d.ts", import.meta.url), "utf8");
  assert.match(node, /export function parseAsync\(html: string, options\?: ParseOptions \| null\): Promise<Document>;/);
  assert.match(node, /export \* from "\.\/node\/parsec_web\.js";/);
  // `[Symbol.dispose]` needs this lib, which a project may not list.
  for (const build of ["parsec_web.d.ts", "node/parsec_web.d.ts"]) {
    const d = await readFile(new URL(`../node_modules/parsec-web/${build}`, import.meta.url), "utf8");
    assert.ok(d.startsWith('/// <reference lib="esnext.disposable" />\n'), build);
  }
});

test("package.json can be imported, and main is the Node build", () => {
  const require = createRequire(import.meta.url);
  const pkg = require("parsec-web/package.json");
  assert.equal(pkg.name, "parsec-web");
  // Tools that predate "exports" go by main: the same file Node's require gets.
  assert.ok(require.resolve("parsec-web").endsWith(pkg.main.slice(2)), pkg.main);
});

test("bytes, sniffed as a browser sniffs them", () => {
  // 日本 in Shift_JIS, named by a <meta>.
  const sjis = new Uint8Array([...new TextEncoder().encode("<meta charset=sjis><p>"), 0x93, 0xfa, 0x96, 0x7b]);
  const doc = parseBytes(sjis);
  assert.equal(doc.text, "日本");
  assert.equal(doc.characterSet, "Shift_JIS");
  assert.equal(doc.encodingConfidence, "certain");
  const e9 = new Uint8Array([0x3c, 0x70, 0x3e, 0xc3, 0xa9]); // <p>é in UTF-8
  // Valid UTF-8 with no declaration is taken for UTF-8, tentatively.
  assert.deepEqual([parseBytes(e9).text, parseBytes(e9).characterSet], ["é", "UTF-8"]);
  // Bytes that aren't UTF-8 fall back to windows-1252.
  assert.equal(parseBytes(new Uint8Array([0x3c, 0x70, 0x3e, 0xe9])).text, "é");
  assert.equal(parseBytes(e9).encodingConfidence, "tentative");
  const utf8 = parseBytes(e9, { transportEncoding: "utf-8" });
  assert.deepEqual([utf8.text, utf8.characterSet, utf8.encodingConfidence], ["é", "UTF-8", "certain"]);
  assert.equal(parseBytes(sjis.slice(19), { defaultEncoding: "shift_jis" }).text, "日本");
  // A label that names no encoding is passed over, as browsers do.
  assert.equal(parseBytes(new Uint8Array([0xe9]), { transportEncoding: "nope" }).characterSet, "windows-1252");
  assert.throws(() => parseBytes(e9, { defaultEncoding: "nope" }), /defaultEncoding/);
  assert.equal(parse("<p>").characterSet, "UTF-8");
  // An array of numbers, or a Buffer, works as a Uint8Array does.
  assert.equal(parseBytes([...e9]).text, "é");
  assert.equal(parseBytes(Buffer.from(e9)).text, "é");
  assert.equal(parse("<p>").encodingConfidence, undefined);

  const parser = new ByteParser({ transportEncoding: "shift_jis" });
  for (const piece of [sjis.slice(0, 23), sjis.slice(23)]) parser.feed(piece);
  const streamed = parser.finish();
  assert.equal(streamed.text, "日本");
  assert.throws(() => parser.feed(e9), /finished/);
});

test("spans for bytes are byte offsets into them", () => {
  const enc = (s) => new TextEncoder().encode(s);
  // <p>日本</p><b>x</b> in Shift_JIS: 4 bytes for the kanji, 6 decoded.
  const page = new Uint8Array([...enc("<meta charset=shift_jis><p class=a>"), 0x93, 0xfa, 0x96, 0x7b, ...enc("</p>\n<b>x</b></i>")]);
  const ascii = (s) => String.fromCharCode(...page.slice(s.start, s.end));
  const whole = parseBytes(page, { spans: true, errors: true });
  const parser = new ByteParser({ spans: true, errors: true });
  for (let i = 0; i < page.length; i += 3) parser.feed(page.slice(i, i + 3));
  for (const doc of [whole, parser.finish()]) {
    const p = doc.selectFirst("p");
    assert.equal(ascii(p.span), "<p class=a>");
    assert.equal(ascii(p.endSpan), "</p>");
    assert.deepEqual([...page.slice(p.firstChild.span.start, p.firstChild.span.end)], [0x93, 0xfa, 0x96, 0x7b]);
    const b = doc.selectFirst("b").span;
    assert.equal(ascii(b), "<b>");
    assert.deepEqual([b.line, b.column], [2, 1]);
    const stray = doc.errors.find((e) => e.code === "unexpected-end-tag");
    assert.equal(ascii({ start: stray.offset, end: stray.offset + 4 }), "</i>");
    assert.deepEqual([stray.line, stray.column], [2, 9]);
  }
});

test("JavaScript parses to ESTree, and pages give up their state", () => {
  const tree = parseJs("export const a = [1, 2];", { module: true });
  assert.equal(tree.sourceType, "module");
  assert.equal(tree.body[0].declaration.declarations[0].init.elements.length, 2);
  assert.throws(() => parseJs("let x = ;"), (e) => e instanceof SyntaxError && e.code === "unexpected-token" && e.column === 9);
  // start and end count UTF-16 units, as a string's indexes do: the emoji is two.
  assert.throws(
    () => parseJs("'é😀' + ;"),
    (e) => e.start === 8 && e.end === 9 && e.frame.includes("^"),
  );
  assert.throws(() => parseJs("(".repeat(1000)), (e) => e.code === "too-deep");
  assert.throws(() => parseJs("1", { maxDepth: 257 }), /maxDepth/);
  assert.throws(() => parseJs("a; ".repeat(100), { maxSteps: 10 }), /maxSteps/);
  assert.deepEqual(pageState("window.__S = {a: !0}"), [{ name: "window.__S", value: { a: true } }]);
  const doc = parse("<script>window.x = [1]</script><script type=application/json>{}</script>");
  assert.deepEqual(doc.pageState(), [{ name: "window.x", value: [1] }]);
});
