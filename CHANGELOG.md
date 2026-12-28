# Changelog

Every change people using Parsec would notice, newest first. Version
numbers follow [Semantic Versioning](https://semver.org/); until 1.0, a
minor release can break the API and a patch release won't.

## Unreleased

### Added

- `invalid-processing-instruction-target`, the HTML Standard's error for
  a processing instruction whose target holds a character other than an
  ASCII alphanumeric, `-` or `_` (`<?a!>`). The input became a comment,
  as the Standard says, but nothing was reported
  ([#286](https://github.com/parsec-html/parsec/issues/286)).

### Changed

- A non-void HTML start tag ending in `/>` (`<div/>`) reports the
  Standard's `non-void-html-element-start-tag-with-trailing-solidus`
  rather than html5lib's older `non-void-element-with-trailing-solidus`.
  Code matching on the old name needs the new one. With these two,
  Parsec reports 51 of the Standard's 52 parse errors by name; the last,
  `surrogate-in-input-stream`, can't occur in a Rust `&str`.

## 0.4.1 - 2026-12-28

Two things the Rust API had and the other languages didn't: XPath
`$variables` from JavaScript and C, and a page's shadow roots from
Python, JavaScript and C. Both only add; code written for 0.4.0 builds
and behaves as before.

### Added

- XPath `$variables` from JavaScript and C, as Python and Rust already
  had them ([#289](https://github.com/parsec-html/parsec/issues/289)).
  `doc.xpath(expr, variables)` and `node.xpath(expr, variables)` take a
  plain object of strings, numbers and booleans, in the WebAssembly
  build and the native Node build alike. In C,
  `parsec_xpath_evaluate_with` takes an array of
  `parsec_xpath_variable`; `parsec_xpath_evaluate` is unchanged. A
  variable the expression uses and isn't given is an error with the
  same message as Python's.
- Shadow roots from Python, JavaScript and C, as Rust already had them
  ([#288](https://github.com/parsec-html/parsec/issues/288)). A page's
  declarative shadow trees were parsed in every binding, but only Rust
  could reach one, so a web component's content was out of reach.
  - Python: `Node.shadow_root`, `Node.host`, `Node.assigned_nodes(flatten=False)`,
    `Node.assigned_slot` and `Node.get_html(serializable_shadow_roots=False, shadow_roots=())`.
  - JavaScript, WebAssembly and native Node alike: `shadowRoot`, `host`,
    `assignedNodes({ flatten })`, `assignedSlot` and
    `getHTML({ serializableShadowRoots })`, named as the DOM names them.
  - C: `parsec_shadow_root`, `parsec_shadow_host`, `parsec_assigned_slot`,
    `parsec_assigned_nodes` and `parsec_get_html` with
    `PARSEC_SERIALIZABLE_SHADOW_ROOTS`.

- `conformance/diagnostics.json` lists every parse error the HTML
  parser reports, 111 codes, each with a link to the HTML Standard where
  it has one and a minimal input that reports it; a test keeps it in
  step with the parser ([#285](https://github.com/parsec-html/parsec/pull/285)).
  [Diagnostics](https://docs.parsec.tools/reference/diagnostics/) is
  the page made from it.

## 0.4.0 - 2026-12-21

`parsec-js` reads `using` and `await using` declarations, the Explicit
Resource Management syntax TC39 finished for ECMAScript 2027. Before, a
script with one was a syntax error. It's 0.4.0 and not 0.3.2 because
the syntax tree has two new kinds of declaration, and Rust code that
matches every kind needs to know them. The Python, Node, WebAssembly
and C bindings hand the tree over as ESTree JSON, so nothing changes
there.

### Added

- `using x = resource()` and `await using x = resource()` in blocks,
  functions, modules and `for` heads, with the early
  errors the specification gives them: not at a script's top level, not
  directly in a `case` clause, not with a pattern, not without an
  initializer, not in `for-in`. `using` on its own, or followed by a
  line break, is still a name, as it was. In ESTree JSON the
  declaration's `kind` is `"using"` or `"await using"`, as acorn has
  it. test262's 484 files for the feature run now and pass (#278).

### Changed

- **Breaking:** `parsec_js::ast::VarKind` has two more variants, `Using`
  and `AwaitUsing`. A `match` over it that names every variant needs two
  more arms (#278).

## 0.3.1 - 2026-11-28

Faster, and lighter if you want it to be. Nothing in the API moved, so
0.3.1 drops in where 0.3.0 was. If all you need is CSS syntax or an
encoding sniffer, turn off the default features and the HTML tree is no
longer compiled in with it. If you read the state pages keep in their
scripts, that read now keeps up with the parse: on nytimes' 852 KB of
it, three times what it was.

### Added

- `parsec-web-css` and `parsec-web-encoding` build without the HTML
  tree. With `default-features = false`, `parsec-web-css` is CSS syntax,
  values and media queries alone, and `parsec-web-encoding` is
  `sniff`, `prescan`, `Offsets` and `locale_default` alone. The cascade
  is the `cascade` feature and `parse_bytes` with `ByteParser` the
  `parse` feature, both on by default, so nothing changes unless you
  turn them off. Without `cascade`, `selector()` in `@supports` is
  false, since there's no selector parser to check it with (#246).

### Changed

- `parsec-js` parses about 5% faster: templates and `for` loop heads no
  longer allocate vectors of their own. Over the bench's 11.6 MB it's
  1.06 times `oxc_parser`'s speed; the smallest inline scripts are
  still behind (#249, part of #190).
- Reading page state is about 3 times as fast. On the nytimes page's
  852 KB `window.__preloadedData`, `page_state_in` went from 155–161 MB/s
  to 498–513, as fast as the parse it reads (463–499). A string decodes
  straight to UTF-8 instead of through UTF-16, the text between escapes
  is copied whole, and a small object finds a repeated key by scanning
  rather than hashing every key. What it returns is unchanged (#252).

## 0.3.0 - 2026-11-25

The first release with JavaScript and XML, and the first under the
project's name, `parsec-web`. `parsec-js` parses ECMAScript 2025 to a
tree and to ESTree JSON, works out scopes and module records, reports
every error with a code and a code frame, reparses only what an edit
touched, and reads the state a page keeps in its scripts without
running them, at 1.05 times `oxc_parser`'s speed. `parsec-xml` parses
XML 1.0 with namespaces, and XPath runs over it. Both are in the C
API, Python, WebAssembly and a new native Node.js build, and so is a
limit on selector matching.

Upgrade if you run XPath over pages you don't control: a name test like
`@id` on an element with 20,000 attributes took 3.9 seconds in 0.2.0,
and takes 4 ms now (see [Fixed](#fixed)).

What breaks, in short (all of it under [Changed
(breaking)](#changed-breaking)):

- The packages are `parsec-web`, `parsec-web-core`, `parsec-web-css`
  and `parsec-web-encoding`. It's one line in `Cargo.toml`, and
  `pip install parsec-web` or `npm install parsec-web`; what you import
  doesn't change.
- The Python wheels need Python 3.10 or newer.
- `parsec_xpath::Item` has a third variant, and `parsec-xpath` reads
  trees through a `Tree` trait.

### Added

- A native build for Node.js, which the npm package `parsec-web` now
  loads in Node wherever there's one for the platform: Linux on x86-64
  and ARM64, with glibc or musl, macOS on both, and Windows on both
  ([#177](https://github.com/parsec-html/parsec/issues/177)). It has the
  WebAssembly's API, names, options and error messages, and parses the
  13 benchmark pages 1.5 times as fast. Each platform's build is an
  optional dependency, `@parsec-web/binding-<platform>`; anywhere else,
  and in browsers, the package is the WebAssembly it was.
  - `parseAsync(html, options)` parses on Node's thread pool and gives a
    promise of the document. With the WebAssembly build it parses before
    it returns.
  - `backend` says which build loaded, and `PARSEC_BACKEND=wasm` or
    `native` chooses one.
  - A panic in the native build is an `Error` (a rejected promise from
    `parseAsync`), as it is in the WebAssembly and Python builds, never
    the end of the process.
- `parsec-xml`, an XML parser of Parsec's own: XML 1.0 (Fifth Edition)
  and Namespaces in XML 1.0, not validating
  ([#169](https://github.com/parsec-html/parsec/issues/169)).
  - `parse`, `parse_with` and `parse_bytes` give a `Document`: an arena
    of nodes in document order, each element's and attribute's `Name`
    resolved to its namespace, a `Span` on every node and attribute,
    attributes in their order, and `xml_lang` and `preserves_space` read
    up the tree.
  - The internal subset's general and parameter entities are expanded
    and its attribute defaults applied. The external subset and external
    entities are never fetched or opened; the document's `warnings` say
    what wasn't read, and a reference to such an entity stays in the
    tree as `NodeKind::EntityRef`.
  - Entity expansion stops with an error past `max_entity_depth` (16)
    or past 1 MiB plus 8 bytes per byte of input, so billion laughs and
    quadratic blowup cost what you allow. Each attribute default the
    internal subset applies counts against the same budget, so a big
    default on many elements stops there too
    ([#230](https://github.com/parsec-html/parsec/pull/230)). Elements nest at most 2,048
    deep by default, and with no limit a million levels parse without
    recursion.
  - A document that isn't well-formed is an `Error` with a stable code,
    its span, and the line and column.
  - `to_xml` and `write_xml` write a document or a subtree back out,
    prefixes and namespace declarations as they were.
  - The W3C XML Conformance Test Suite runs in `cargo test`
    ([#170](https://github.com/parsec-html/parsec/issues/170)): 1,915
    cases pass and none fail, and every skipped case says why.
  - XPath 1.0 over the document with the `xpath` feature, off by
    default: `parsec_xml::xpath` is `parsec-xpath` without its HTML
    tree, and `Document` implements its `Tree`
    ([#171](https://github.com/parsec-html/parsec/issues/171)). Names
    compare exactly, `xmlns` and `xmlns:*` aren't attributes, `id()`
    finds `xml:id` and attributes the internal subset declares `ID`,
    and `lang()` reads `xml:lang`. `NodeId::from_index` turns a result's
    node back into a `NodeId`. The namespace axis has the namespaces in
    scope at each element. libxml2's XPath document tests run in
    `cargo test`: all 84 pass.
  - `bench/` times it against libxml2 v2.15.4, roxmltree and quick-xml
    on real XML: 1,314 MB/s to libxml2's 495 over 102 MB
    ([#172](https://github.com/parsec-html/parsec/issues/172)).
- The XML parser is in every binding: a document from text or bytes in
  the encoding it declares, walked node by node with each name's prefix,
  local part and namespace, attributes with theirs, text, spans, and
  serialization back to XML. A document that isn't well-formed, or that
  runs past `max_depth` or the entity limits, is an error with its code,
  line and column, so a billion laughs fails at once
  ([#174](https://github.com/parsec-html/parsec/issues/174),
  [#175](https://github.com/parsec-html/parsec/issues/175),
  [#176](https://github.com/parsec-html/parsec/issues/176)).
  - C: `parsec_xml_parse` gives a `parsec_xml_document`, read with
    `parsec_xml_*` functions that mirror the HTML ones (parent, children
    and siblings, names, `parsec_xml_attr_at`, `parsec_xml_attr_get_ns`,
    `parsec_xml_text`, `parsec_xml_serialize`, spans, line and column,
    and warnings), freed by `parsec_xml_document_free`. An error is
    `PARSEC_ERR_XML` with a `parsec_xml_error`.
  - Python: `parsec_html.xml.parse()` takes `str` or `bytes` and gives
    an `XMLDocument` of `XMLNode`s with the HTML parser's names (`tag`,
    `parent`, `next`, `attributes`, `text()`, `source_range`) plus
    `local_name`, `prefix`, `namespace` and `attribute_list`. An error
    raises `XMLSyntaxError`, a `ValueError`.
  - WebAssembly and the native Node build: `parseXml` and
    `parseXmlBytes` give an `XmlDocument` of `XmlNode`s with the DOM's
    names (`namespaceURI`, `getAttributeNS`, `childNodes`), and throw a
    `SyntaxError` with `code`, `line` and `column`. It adds 113 KB to the
    `.wasm` (44 KB gzipped); `--no-default-features` builds the HTML
    parser alone, and CI fails if that build grows past its ceiling.
  - `parsec-xml` gains `Document::node`, a node by its number, checked;
    `parsec-base` gains `LineIndex::owned`, an index that keeps its text.
- The start of a JavaScript parser of Parsec's own, in two new crates
  ([#143](https://github.com/parsec-html/parsec/issues/143),
  [#147](https://github.com/parsec-html/parsec/issues/147)).
  - `parsec-base` is the plumbing every parser here will share: `Span`,
    `LineIndex` (line, column and UTF-16 offsets), `Diagnostic` and
    `Severity`, `Limits` and `Budget`. It has no dependencies.
  - `parsec-js` lexes ECMAScript 2025: identifiers with Unicode 17.0's
    `ID_Start` and `ID_Continue` and escapes, every numeric literal form,
    strings, template parts, regular expression literals, punctuators,
    comments, a hashbang, and Annex B's HTML-like comments in scripts.
    You pass the goal (`Goal::Div`, `Goal::RegExp` and the template
    ones), so `/` and `}` are never guessed. A legacy octal literal or
    escape is flagged on its token, and reported as an error in a
    module.
  - test262 runs in `cargo test`, and CI's summary has its counts
    ([#148](https://github.com/parsec-html/parsec/issues/148)).
  - `bench/` times the lexer against oxc's and swc's with
    `parsec-web-bench js-lex`: 347 MB/s to oxc's 568 and swc's 328 over
    the 11.6 MB JavaScript corpus, with all three reading the same tokens
    ([#149](https://github.com/parsec-html/parsec/issues/149)).
  - `parsec-js` parses ECMAScript 2025 scripts and modules: `parse`
    gives an `Ast` with a span on every node and the comments beside
    it, or the first syntax error as a `Diagnostic`, and
    `Ast::to_estree` writes ESTree JSON in acorn's shape. Modules have
    every `import` and `export` form, import attributes and top-level
    `await`. All 48,408 test262 files that should parse do, and 3,824
    of the 4,374 that shouldn't fail; the rest need scope analysis
    ([#152](https://github.com/parsec-html/parsec/issues/152),
    [#153](https://github.com/parsec-html/parsec/issues/153),
    [#154](https://github.com/parsec-html/parsec/issues/154)).
  - The parser's recursion stops at `Limits::max_depth`, 256 levels by
    default, with a `too-deep` error, and its tokens at
    `Limits::max_steps`: a million-deep `((((` is an error, not a stack
    overflow ([#155](https://github.com/parsec-html/parsec/issues/155)).
  - `parsec_js::data` reads the state pages keep in scripts, as JSON,
    without running them. `literal` turns an expression of literals
    into a `Json` value or refuses with a span and a reason;
    `page_state` finds `window.X = …`, top-level `var`, `JSON.parse("…")`,
    Nuxt 2's `window.__NUXT__=(function(…){…}(…))` and Next.js's
    `self.__next_f` pushes; `json` parses JSON as strictly as
    `JSON.parse` ([#162](https://github.com/parsec-html/parsec/issues/162),
    [#163](https://github.com/parsec-html/parsec/issues/163)).
  - `parsec_js::scope` works out what each name refers to.
    `Scopes::analyze` builds a program's scopes and bindings, with `var`
    and functions hoisted and Annex B's functions in sloppy blocks,
    resolves every reference or lists it as free, flags references in
    the TDZ, and marks the scopes a direct `eval` or a `with` makes
    dynamic. A name declared twice where the spec forbids it is a
    diagnostic, `duplicate-declaration` or `lexical-var-conflict`
    ([#158](https://github.com/parsec-html/parsec/issues/158)).
  - `parsec_js::regexp::validate` checks a regular expression's pattern
    and flags by the pattern grammar and its early errors, in each mode
    (no flag with Annex B's additions, `u`, `v`), and gives the error a
    `RegExp` would throw, with a code like `regexp-range-order` or
    `regexp-property`.
  - `parsec_js::early_errors` gives the early errors the parser leaves
    for a later pass: names declared twice, an export of a name the
    module never declares (`export-undeclared`), and regular expression
    patterns. With it, all 4,374 of test262's parse negatives fail
    ([#159](https://github.com/parsec-html/parsec/issues/159)).
  - `parsec_js::module::ModuleRecord` has a module's imports and
    exports as the spec records them: requested modules with their
    import attributes, ImportEntry records, and ExportEntry records in
    local, indirect and star lists
    ([#160](https://github.com/parsec-html/parsec/issues/160)).
  - Every `parsec-js` diagnostic code is listed in
    `parsec_js::diagnostics` with what it means and the spec section it
    comes from, and a code won't be renamed. Errors that involve a
    second place point at it with a label: the first of two
    declarations, labels or constructors, and the `(`, `[` or `{` still
    open. `Diagnostic::render` in `parsec-base` prints a diagnostic as a
    code frame, with tabs expanded, wide characters measured, and a
    minified line cut to a window around the error.
    `parse_recovering` skips a statement that fails and goes on, so one
    parse reports every error, not only the first
    ([#166](https://github.com/parsec-html/parsec/issues/166)).
  - `Ast::reparse` brings a tree up to date after an `Edit` by parsing
    only the smallest function body or statement around it, and the
    tree is the one `parse` gives for the new source. Where a piece
    can't be sure of that (an edit that opens a comment or string past
    it, a directive prologue, a parameter list, `import` or `export`),
    the source is parsed whole. A test checks it against `parse` on
    random edits, and a `reparse` fuzz target joins the nightly run
    ([#167](https://github.com/parsec-html/parsec/issues/167)).
  - `bench/` times the parser against oxc's and swc's with
    `parsec-web-bench js`: 375 MB/s over the 11.6 MB corpus of bundles
    and inline scripts, 1.05 times `oxc_parser` and 2.5 times
    `swc_ecma_parser`, holding 44 MB on typescript.js to oxc's 67
    ([#156](https://github.com/parsec-html/parsec/issues/156),
    [#215](https://github.com/parsec-html/parsec/pull/215),
    [#236](https://github.com/parsec-html/parsec/pull/236),
    [#239](https://github.com/parsec-html/parsec/pull/239)).
- Every binding can now put a limit on selector matching. Most
  selectors cost one walk of the tree, but `div:has(span div)` over a
  few thousand nested divs costs millions of steps, and a crawler
  running selectors or pages it doesn't control needs a way to stop
  that. A limit that runs out is an error, never half the matches
  ([#135](https://github.com/parsec-html/parsec/issues/135)).
  - C: `parsec_select_with` and `parsec_matches_with` take `max_steps`
    and `budget_us` (0 for none) and give `PARSEC_ERR_TIMEOUT` past
    either. `parsec_select` is unchanged.
  - Python: `css()`, `css_first()`, `css_matches()` and
    `any_css_matches()` take keyword-only `max_steps=` and `budget=`
    (seconds), and raise `TimeoutError`, as a parse `budget=` does.
  - WebAssembly: `select`, `selectFirst` and `matches` take
    `{ maxSteps }`, and throw an Error naming `maxSteps`. There's no
    time limit there, since wasm32 has no clock.
- The JavaScript parser is in every binding: a script or a module to
  ESTree in acorn's shape, and the state a page keeps in its scripts,
  read without running anything. A syntax error carries its code, line,
  column, offsets and a code frame; nesting past `max_depth` (at most
  and by default 256) is an error, never a stack overflow
  ([#174](https://github.com/parsec-html/parsec/issues/174),
  [#175](https://github.com/parsec-html/parsec/issues/175),
  [#176](https://github.com/parsec-html/parsec/issues/176)).
  - C: `parsec_js_parse` gives ESTree JSON with byte offsets,
    `parsec_js_page_state` a script's state as JSON, and
    `parsec_js_document_state` the state of every script in a parsed
    page. A syntax error is `PARSEC_ERR_JS` with a `parsec_js_error`,
    and `max_steps` past its limit `PARSEC_ERR_TIMEOUT`.
  - Python: `parsec_html.js.parse()` gives dicts and lists, with
    `start` and `end` as `str` indexes, and raises `JSSyntaxError` (a
    `ValueError`) or, past `max_steps=`, `TimeoutError`;
    `parsec_html.js.page_state()` and `HTMLParser.page_state()` give the
    state as lists of dicts.
  - WebAssembly and the native Node build: `parseJs`, `pageState` and
    `Document.pageState` give plain objects, and a syntax error is a
    `SyntaxError` with `code`, `line`, `column`, `start`, `end` and
    `frame`. They add 193 KB to the `.wasm` (79 KB gzipped); `--no-default-features` builds the HTML
    parser alone, and CI fails if that build grows past its ceiling.
  - `parsec-js` gains what the bindings needed: `EstreeOptions::offsets`
    counts `start` and `end` in UTF-16 units, characters or bytes;
    `data::script_type` says how a browser runs a `<script>` by its
    `type`; and `Found::write_json` writes a piece of page state as
    JSON. `LineIndex::char_offset` is new in `parsec-base`.

### Changed (breaking)

- Parsec publishes as `parsec-web` on crates.io, PyPI and npm, the
  project's name now that it parses CSS, JavaScript and XML as well as
  HTML ([#213](https://github.com/parsec-html/parsec/issues/213)).
  `parsec-html-core`, `parsec-html-css` and `parsec-html-encoding` are
  `parsec-web-core`, `parsec-web-css` and `parsec-web-encoding`; the
  other crates keep their names. What you import doesn't change: in
  Rust it's still `parsec`, `parsec_css` and `parsec_encoding`, and in
  Python still `parsec_html`. In JavaScript, import `parsec-web`.
  `parsec-html` stays at 0.2, pointing here.
- The Python wheels need Python 3.10 or newer: 3.9 reached end of life
  in October 2025, and its CI jobs kept a pytest with a known
  vulnerability ([#220](https://github.com/parsec-html/parsec/issues/220)).
- `parsec_xpath::Item` has a third variant, `Item::Ns { owner, decl }`,
  for a namespace node, so a `match` on it needs an arm for it.
  `Doc::namespace_at(decl)` gives its prefix and URI.

### Changed

- `parsec-xpath` reads trees through a `Tree` trait, so XPath can run
  over a tree other than Parsec's HTML document, such as `parsec-xml`'s
  (#171). The HTML document's impl is behind a default `html` feature;
  with `default-features = false` the crate builds without the HTML
  parser. `Index::build` is generic over the tree, so a call through a smart pointer (a `Ref` or a lock guard) needs `&*doc` where `&doc` coerced before. `Doc::xml` and `Namespaces::id_of` are gone: an XML document
  in the HTML tree goes through `XmlTree`, and namespace tests compare
  URIs. In XML, `local-name()` of a processing instruction is now its
  whole target, as libxml2 has it.

### Fixed

- XPath read an element's attributes by walking every one before the
  one it wanted, so a name test like `@id` on an element with 20,000
  attributes took quadratic time: 3.9 seconds where it now takes 4 ms.
  A page built to stall a crawler's XPath could have used it.
  `Document::attr_at(id, i)` reads one attribute in constant time.
- XPath's `namespace::` axis was always empty. It now has the namespaces
  in scope at an element, in libxml2's order: `xml` first, then the
  outermost element's bindings. `xmlns=""` takes the default namespace
  away and leaves no node for it. In XML, `parsec-xml`'s `Document`
  reports its `xmlns` attributes; in HTML, every element has only the
  `xml` namespace, as lxml gives it. The Python, Node.js and
  WebAssembly bindings give a namespace node as its URI, a string, as
  they give an attribute as its value. The C API gives it as its
  element with `PARSEC_NS_ATTR` in place of an attribute index.
- The Python wheels, the npm package and the C library are built with
  `url` 2.5.9, for RUSTSEC-2026-0592: `Url::origin()` on a deeply
  nested `blob:` URL overflowed the stack. Parsec only calls
  `Url::parse`, so it never reached it
  ([#221](https://github.com/parsec-html/parsec/pull/221)).

## 0.2.0

A security release. A page could crash any program using Parsec
0.1.0: a few thousand nested `<template>`s overflowed the stack, which
nothing can catch, and ended the process in every binding. That's
fixed, along with inputs built to take quadratic time, a buffer that
could overflow on huge input, panics in XPath, edit calls that wrote
names as markup, positions in the C API, wheels 0.1.0 didn't ship, and
docs that said more than the code did. Upgrade if Parsec reads pages
you don't control.

It's 0.2.0, not 0.1.1, because the edit API changed shape: see
[Changed](#changed-1). Until 1.0, a minor release can break the API and
a patch release won't.

### Changed

- `Document::create_element` returns `Result<NodeId, EditError>`, and
  `set_attr`, `add_attr`, `set_attrs`, `rename` and `rename_attr`
  return `Result<(), EditError>`. A name `createElement` or
  `setAttribute` would refuse (empty, or with whitespace, `/`, `>`,
  `=`, a quote or a control character in it) is the new
  `EditError::InvalidName`, instead of being written out as markup.
  `create_element_as_parsed` and `add_attr_as_parsed` take a name as
  given, for copying a parsed node into another document, as
  `importNode` does: the parser makes names like `a"b` that the checks
  refuse ([#136](https://github.com/parsec-html/parsec/pull/136)).
- `MatchOptions` and `MatchTimeout` have a new field, `max_steps`: a
  limit on selector matching that needs no clock, so it works on wasm32
  too (#136). Code that builds either with a struct literal needs
  `..Default::default()`.
- In C, `parsec_create_element` and `parsec_attr_set` refuse those
  names with `PARSEC_NO_NODE` and `PARSEC_ERR_INVALID`; in Python,
  `create_node` and setting an attribute raise `ValueError`; in
  JavaScript, `setAttribute` throws (#136).

### Parser

- Nested `<template>`s at the end of the input no longer recurse, so no
  page can overflow the stack: a hundred thousand of them parse on a
  256 KB thread. Nothing else in the parser recurses on what a page
  holds either (#136).
- A page full of NUL bytes, each of which becomes three, can no longer
  push the parse buffer past 2^30 bytes, where it panicked or read
  another string (#136).
- Checking a tag's attributes for duplicates is linear, and the time
  budget fires inside a long run of them: 100,000 attributes on one tag
  took 12.8 s and take 10 ms. Attributes merged onto `<body>` and
  `<html>` were quadratic the same way (#136).
- `</body>`, `</html>` and heading end tags under very deep nesting,
  `:has()` with more than one compound, and nested `:is()` no longer
  take quadratic time, and `line_col` keeps a line index instead of
  counting from the start each call (#136).
- `pretty` stops indenting past 100 levels, so a deep tree can't make a
  string of gigabytes, and writes the newline the parser drops after
  `<pre>`, `<textarea>` and `<listing>` (#136).
- `max_depth: Some(0)` keeps the `<html>` element's children at depth 1,
  as `Some(1)` does, instead of dropping them (#136).

### XPath

- A scope past the end of the document, a node made after the index,
  an empty index, a subtree index used from outside it, or another
  document's index is an `XPathError` instead of a panic, or, for the
  last, an answer from the wrong document (#136).
- The work limit counts `lang()`'s climbs and string values' text, and
  is lower, so no single query runs for tens of seconds (#136).

### CSS

- A stylesheet or `style` attribute nested tens of thousands deep no
  longer overflows the stack. Functions, blocks and rules nest at most
  `MAX_NESTING` (256) deep, counted together; anything deeper is dropped
  as it's read, and a rule dropped that way is an `InvalidRule` error.
  The cascade looks 128 rules deep
  ([#128](https://github.com/parsec-html/parsec/pull/128)).
- `var()` substitution copies in at most 1 MiB, so custom properties
  that double each other can't take gigabytes and tens of seconds. Past
  that the value is invalid at computed-value time (#128).
- Nested style rules' selectors, with their parents written in, stop at
  64 KiB, and a lone parent is written in without `:is()`, which matched
  in time that doubled per level of nesting (#128).
- `@layer` names are looked up in a map and may have 64 parts, so a long
  dotted name or deep `@layer` nesting no longer takes minutes (#128).
- `parse_block_contents` on rules with no `;` between them, `a{}a{}…`,
  is linear instead of quadratic, and so is `parse_stylesheet_deep` on
  the same inside a block (#128).
- `cargo doc` builds every crate with warnings denied, in CI too (#128).

### C API

- With `PARSEC_SPANS` or `PARSEC_ERRORS`, spans and error offsets index
  the bytes you passed even when they aren't valid UTF-8; before, they
  counted the U+FFFD copy and could point past your buffer
  ([#129](https://github.com/parsec-html/parsec/pull/129)).
- `parsec_line_col` with an offset near `SIZE_MAX` gives an answer
  instead of a panic or a wrong one (#129).
- A `parsec_select` callback that changes the document gets
  `PARSEC_ERR_BUSY`; one that frees it has it freed when `parsec_select`
  returns (#129).
- `parsec.h` defines `PARSEC_VERSION` and its major, minor and patch
  parts, and says what's undefined about `parsec_string_free` and what
  ends the process (#129).

### URL

- A host label over 4,000 code points (`punycode::MAX_LABEL`) fails
  instead of taking seconds of Punycode work. All 4,565 WPT URL cases
  still pass (#129).

### Python

- Wheels for CPython 3.14 and 3.15 with the GIL on macOS and Windows,
  which 0.1.0 didn't have, and the release job fails if any expected
  wheel is missing ([#132](https://github.com/parsec-html/parsec/pull/132)).
- Wheels and the sdist carry `LICENSE` and `NOTICE`, and PyPI lists each
  supported Python version (#132).
- `Node.strip_tags()` and `Node.unwrap_tags()` include the node itself
  when it matches, as selectolax does (#132).
- The docs say what `decompose()` refuses, how `line_col()` counts
  without positions, and how XPath numbers become strings next to lxml
  (#132).

### WebAssembly

- The TypeScript types compile without `lib: esnext.disposable`
  ([#130](https://github.com/parsec-html/parsec/pull/130)).
- `package.json` exports `./package.json` and has a `main` (#130).
- The README says when to call `free()` or use `using`: in a loop that
  doesn't yield, the garbage collector never gets to run (#130).

### Packaging and docs

- crates.io pages show the header image, and their links work
  ([#131](https://github.com/parsec-html/parsec/pull/131)).
- The crates no longer carry their test suites and data (#131).
- The README's claims are corrected: two dependencies, not one; what
  can still end a C program; which inputs are still quadratic; the
  WebAssembly size; and WPT totals with their skipped cases (#130).

Fixes to the parser core itself arrive with the next sync from Netweir,
which adds them to this entry.

## 0.1.0

The first release. It's on crates.io, PyPI and npm as `parsec-html`, and
the C library is attached to the
[GitHub release](https://github.com/parsec-html/parsec/releases/tag/v0.1.0).

### Packages

- **`parsec-html` on crates.io** is the one crate to depend on. The parser
  is at its top (`use parsec::...`), and each standard is a module behind
  a feature: `encoding`, `url` and `xpath` are on by default, `css` (as
  `parsec::stylesheet`) is off. Underneath, it's built from
  `parsec-html-core`, `parsec-html-encoding`, `parsec-url`, `parsec-xpath`
  and `parsec-html-css`, which are published so it can depend on them.
- Every crate is built twice from fresh checkouts and must come out the
  same byte for byte, then attested; the published `.crate` files are
  checked against those
  ([#76](https://github.com/parsec-html/parsec/pull/76)).

### HTML parser

- The HTML Standard's tokenizer and tree builder, with fragments, a tree
  you can edit, and serialization as `innerHTML`, `outerHTML`, text,
  pretty-printed or in the html5lib format
  ([#1](https://github.com/parsec-html/parsec/pull/1),
  [#93](https://github.com/parsec-html/parsec/pull/93)).
- A page can be parsed as it arrives, with `Parser::feed` and `finish`,
  and builds the same tree from any split
  ([#114](https://github.com/parsec-html/parsec/pull/114)).
- Parse errors are reported with the spec's names and their line and
  column ([#106](https://github.com/parsec-html/parsec/pull/106)), and
  every node and attribute can carry its byte range in the source
  ([#102](https://github.com/parsec-html/parsec/pull/102)).
- A `<template shadowrootmode>` attaches a declarative shadow root, with
  slots and the flat tree
  ([#119](https://github.com/parsec-html/parsec/pull/119)).
- A `NodeId` for a removed node reads as nothing, and `is_removed` says
  so, instead of reading the old node
  ([#121](https://github.com/parsec-html/parsec/pull/121)).
- The crafted pages that crashed the parser, hung serialization or made
  it crawl no longer do, and limits on time, input size and tree depth
  are yours to set
  ([#49](https://github.com/parsec-html/parsec/pull/49),
  [#84](https://github.com/parsec-html/parsec/pull/84),
  [#96](https://github.com/parsec-html/parsec/pull/96)).

### Selectors

- Selectors Level 4 in `parsec::css`, with `:has()`, `:nth-child(… of S)`,
  the form states, `:lang()`, `:dir()`, `:target`, `:local-link`,
  `:blank`, `:defined`, `pattern=` with `\p{…}`, `||` and `:nth-col()`,
  and namespace prefixes
  ([#62](https://github.com/parsec-html/parsec/pull/62),
  [#90](https://github.com/parsec-html/parsec/pull/90),
  [#103](https://github.com/parsec-html/parsec/pull/103),
  [#107](https://github.com/parsec-html/parsec/pull/107)).
- The web-platform-tests selector cases run in `cargo test`
  ([#105](https://github.com/parsec-html/parsec/pull/105)).

### Encoding (`parsec::encoding`)

- `parse_bytes` sniffs a page's encoding as a browser does and parses it;
  `ByteParser` does the same as the bytes arrive
  ([#79](https://github.com/parsec-html/parsec/pull/79),
  [#115](https://github.com/parsec-html/parsec/pull/115)).

### URL (`parsec::url`)

- The WHATWG URL Standard, `URLSearchParams`, IDNA, Punycode and Unicode
  normalization, passing all 4,565 web-platform-tests URL cases
  ([#77](https://github.com/parsec-html/parsec/pull/77),
  [#86](https://github.com/parsec-html/parsec/pull/86)).

### XPath (`parsec::xpath`)

- XPath 1.0 over the parsed document, passing libxml2's expression tests
  but its own extensions
  ([#104](https://github.com/parsec-html/parsec/pull/104)).

### CSS (`parsec::stylesheet`, feature `css`)

- CSS Syntax Level 3: the tokenizer, the parser and serialization, with a
  span on every rule ([#87](https://github.com/parsec-html/parsec/pull/87),
  [#89](https://github.com/parsec-html/parsec/pull/89)).
- Typed values for all 822 properties in the specs, written back in
  CSSOM's canonical forms
  ([#91](https://github.com/parsec-html/parsec/pull/91),
  [#98](https://github.com/parsec-html/parsec/pull/98)).
- The cascade and computed values, with media queries, `@layer`,
  `@scope`, `@container`, `@import`, `@property` and pseudo-elements
  ([#94](https://github.com/parsec-html/parsec/pull/94),
  [#99](https://github.com/parsec-html/parsec/pull/99),
  [#109](https://github.com/parsec-html/parsec/pull/109),
  [#112](https://github.com/parsec-html/parsec/pull/112)).

### C API

- `libparsec`, shared and static, with `parsec.h`, pkg-config and CMake
  files, packaged for Linux, macOS and Windows on x86-64 and ARM
  ([#78](https://github.com/parsec-html/parsec/pull/78)).
- XPath, positions, parse errors and bytes in any encoding, whole or
  streamed ([#108](https://github.com/parsec-html/parsec/pull/108),
  [#118](https://github.com/parsec-html/parsec/pull/118)).

### Python

- `pip install parsec-html`: selectolax's API, free-threaded Python
  included ([#80](https://github.com/parsec-html/parsec/pull/80)), with
  XPath, positions and parse errors
  ([#108](https://github.com/parsec-html/parsec/pull/108)), and `bytes`
  sniffed as browsers do, whole or streamed
  ([#118](https://github.com/parsec-html/parsec/pull/118)).

### WebAssembly

- `npm install parsec-html`: the parser and selectors for browsers and
  Node ([#97](https://github.com/parsec-html/parsec/pull/97)), with XPath,
  spans, parse errors and bytes sniffed as browsers do
  ([#108](https://github.com/parsec-html/parsec/pull/108),
  [#118](https://github.com/parsec-html/parsec/pull/118)).
