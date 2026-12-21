<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/parsec-html/parsec/main/assets/parsec-header-animated-dark.svg">
    <img src="https://raw.githubusercontent.com/parsec-html/parsec/main/assets/parsec-header-animated-light.svg" alt="Parsec: the parsing foundation for the web" width="100%">
  </picture>
</h1>

<p align="center">The parsing foundation for the web, in Rust.</p>

<p align="center">
  <a href="https://crates.io/crates/parsec-web"><img src="https://img.shields.io/crates/v/parsec-web" alt="crates.io"></a>
  <a href="https://pypi.org/project/parsec-web/"><img src="https://img.shields.io/pypi/v/parsec-web" alt="PyPI"></a>
  <a href="https://www.npmjs.com/package/parsec-web"><img src="https://img.shields.io/npm/v/parsec-web" alt="npm"></a>
  <a href="https://docs.rs/parsec-web"><img src="https://img.shields.io/docsrs/parsec-web" alt="docs.rs"></a>
  <a href="https://github.com/parsec-html/parsec/actions/workflows/ci.yml"><img src="https://github.com/parsec-html/parsec/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.bestpractices.dev/projects/16340"><img src="https://www.bestpractices.dev/projects/16340/badge" alt="OpenSSF Best Practices"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/parsec-html/parsec"><img src="https://api.scorecard.dev/projects/github.com/parsec-html/parsec/badge" alt="OpenSSF Scorecard"></a>
</p>

<p align="center">
  <a href="https://parsec.tools">Website</a> ·
  <a href="https://docs.parsec.tools/getting-started/">Get started</a> ·
  <a href="https://docs.parsec.tools">Docs</a> ·
  <a href="https://parsec.tools/benchmarks/">Benchmarks</a> ·
  <a href="https://parsec.tools/roadmap/">Roadmap</a>
</p>

Parsec reads HTML, CSS, JavaScript, XML, URLs and text encodings the way
the standards say a browser should, and hands you the result. Each
language is its own crate with its own tree, so if all you want is CSS
you don't compile an HTML tokenizer, and if all you want is HTML you
never build a JavaScript parser. It runs from Rust, Python, JavaScript
and C.

It's built for the pages people actually send: broken markup, a
`<meta>` that lies about the encoding, 30 MB tables, inputs written to
make a parser crawl. Every part is checked against the suite its
standard publishes, and every Monday it's run against a slice of the
real web.

## The parsers

| | What you get | Crate | Checked against |
|---|---|---|---|
| [HTML](https://parsec.tools/html/) | The HTML Standard's tokenizer and tree builder, fragments, streaming, CSS selectors Level 4, declarative shadow DOM, editing and serializing | `parsec-web-core` | html5lib tree construction: 3,898 pass, none fail |
| [CSS](https://parsec.tools/css/) | Syntax Level 3, a typed value for all 822 properties, media queries and the cascade through to computed values | `parsec-web-css` | web-platform-tests CSS parsing: 14,758 pass, 135 don't yet |
| [JavaScript](https://parsec.tools/javascript/) | ECMAScript 2025 scripts and modules (and `using` declarations, done, not released yet) to a tree with spans, ESTree JSON, scopes, module records, and page state read without running anything | `parsec-js` | test262: 52,782 pass, none fail |
| [XML](https://parsec.tools/xml/) | XML 1.0 with namespaces, not validating, with a span on every node, and XPath 1.0 over it | `parsec-xml` | W3C XML conformance: 1,915 pass, none fail |
| [URL](https://parsec.tools/url/) | The WHATWG URL Standard: parsing, setters, `URLSearchParams` and IDNA | `parsec-url` | web-platform-tests URL: 4,565 pass, none fail |
| [Encoding](https://parsec.tools/encoding/) | A page's encoding found the way a browser finds it, then decoded, whole or as the bytes arrive | `parsec-web-encoding` | WPT legacy multi-byte: 62,352 pass, none fail |

XPath 1.0 has its own crate too, `parsec-xpath`, and `parsec-web` is
the one most people install: HTML, CSS, encodings, URLs and XPath
together. Everything in the table is released, in 0.3.1. Those counts
come from the 35 suites Parsec runs; the
[standards page](https://parsec.tools/standards/) has all of them,
679,730 passing tests in all, with what each one skips and why.

## Try it

The same page in each language: three books, one sold, and the two
that are left.

```sh
cargo add parsec-web
```

```rust
use parsec::css::SelectorList;

fn main() {
    let doc = parsec::parse(
        r#"<ul>
  <li class="book"><a href="/p/1">Dune</a></li>
  <li class="book sold"><a href="/p/2">Emma</a></li>
  <li class="book"><a href="/p/3">Ulysses</a></li>
</ul>"#,
        false,
    );
    let in_stock = SelectorList::parse("li.book:not(.sold) a").unwrap();
    for a in in_stock.select(&doc, doc.root()) {
        let href = doc.attrs(a).find(|&(_, name, _)| name == "href").map(|(_, _, value)| value);
        println!("{} {}", doc.text(a), href.unwrap_or(""));
    }
}
```

It prints `Dune /p/1` and `Ulysses /p/3`. The package is `parsec-web`
and the crate you `use` is `parsec`.

<details>
<summary>Python</summary>

```sh
pip install parsec-web
```

```python
from parsec_html import HTMLParser

page = HTMLParser("""<ul>
  <li class="book"><a href="/p/1">Dune</a></li>
  <li class="book sold"><a href="/p/2">Emma</a></li>
  <li class="book"><a href="/p/3">Ulysses</a></li>
</ul>""")

for a in page.css("li.book:not(.sold) a"):
    print(a.text(), a.attributes["href"])
```

The API is selectolax's, so moving over is mostly a change of import.
You install `parsec-web` and import `parsec_html`.

</details>

<details>
<summary>JavaScript, in Node or a browser</summary>

```sh
npm install parsec-web
```

```js
import { parse } from "parsec-web";

const doc = parse(`<ul>
  <li class="book"><a href="/p/1">Dune</a></li>
  <li class="book sold"><a href="/p/2">Emma</a></li>
  <li class="book"><a href="/p/3">Ulysses</a></li>
</ul>`);

for (const a of doc.select("li.book:not(.sold) a")) {
  console.log(a.textContent, a.getAttribute("href"));
}
```

On Linux, macOS and Windows, Node gets a native build; anywhere else it
falls back to WebAssembly.

</details>

<details>
<summary>C</summary>

Each [release](https://github.com/parsec-html/parsec/releases) has a
package per platform with the shared and static library, `parsec.h`,
and pkg-config and CMake files.

```c
#include <stdio.h>
#include <string.h>
#include <parsec.h>

static int print_text(parsec_node a, void *doc) {
    char *text = parsec_text(doc, a, NULL);
    puts(text);
    parsec_string_free(text);
    return 0;
}

int main(void) {
    const char *html = "<ul><li class=book><a href=/p/1>Dune</a>"
                       "<li class='book sold'><a href=/p/2>Emma</a>"
                       "<li class=book><a href=/p/3>Ulysses</a></ul>";
    const char *css = "li.book:not(.sold) a";
    parsec_document *doc;
    parsec_selector *sel;
    if (parsec_parse(html, strlen(html), 0, &doc) != PARSEC_OK) return 1;
    if (parsec_selector_compile(css, strlen(css), &sel, NULL) != PARSEC_OK) return 1;
    parsec_select(doc, sel, parsec_root(), print_text, doc);
    parsec_selector_free(sel);
    parsec_document_free(doc);
    return 0;
}
```

</details>

[Getting started](https://docs.parsec.tools/getting-started/) goes from
there, and [Install](https://docs.parsec.tools/install/) has every
platform and feature flag.

## How fast

On 13 real pages, 24 MB of Wikipedia, MDN, GitHub, the BBC, the HTML
spec and others, Parsec parses 362 MB a second. Lexbor's C manages 242
and html5ever 83, and Parsec is ahead of both on every page. Across
1,746 production pages fetched on 29 November 2026, 563 MB, it's 1,007
MB a second to Lexbor's 543, with all three building the same number
of elements on every page. Its selectors are 2.9 times as fast as
Lexbor's over the same pages.

Those are one machine's numbers, an Apple M2 Max, taken on 29 November
2026 and committed with the command that made them in
[`bench/results`](https://github.com/parsec-html/parsec/tree/main/bench/results). Parsec doesn't win everywhere: oxc parses the smallest
inline scripts on those pages faster, and the
[benchmarks](https://parsec.tools/benchmarks/) say by how much. Every
figure comes with the command that made it, so you can run them on
yours; [the method](https://parsec.tools/benchmarks/methodology/) takes
about five minutes to try.

## Tested against the web, not only the specs

Spec suites tell you a parser is right by the standard. They can't
tell you it survives the pages a crawler meets. That's what
[Netweir](https://github.com/netweir/netweir) is for: it's the crawling
and extraction framework the HTML parser was first written for, and
since Netweir 0.12.0 it builds on Parsec's crates from crates.io like
anyone else. Every Monday, Netweir's CI fetches 300 of a pinned list of
2,709 production URLs, a different slice each week, and parses each page
with Parsec and with html5ever. If Parsec panics, hangs, or builds a
tree html5ever disagrees with, the run fails, and the page that broke
it is cut down to a test here. [Netweir and Parsec](https://parsec.tools/netweir/)
has the whole loop.

## Safe with input you didn't write

Parsec is Rust, with one `unsafe` block in the parser and its reasoning
written beside it; the C API's `unsafe` is all at the boundary. Outside
that, the compiler rules out use-after-free and buffer overflows. It
can't rule out a page that takes forever, so you set the limits: a
time budget per parse, a cap on input size, and a maximum tree depth.
The XML parser stops billion laughs with an error and never fetches
anything. Eight fuzz targets run every night across the HTML, CSS,
JavaScript and XML parsers.
[Security](https://parsec.tools/security/) has the threat model, and
[SECURITY.md](https://github.com/parsec-html/parsec/blob/main/SECURITY.md) says how to report a problem privately.

## Coming from Lexbor

If you use Lexbor today, through selectolax, PHP's `Dom\HTMLDocument`,
nokolexbor or lazy_html, the HTML parser was built with you in mind:
positions on every node, parse errors with the spec's names, XPath,
documents you can share across threads, and a node that reads as
nothing after it's removed rather than a dangling pointer.
[Parsec and Lexbor](https://parsec.tools/parsec-vs-lexbor/) compares
the two fairly, including where Lexbor is ahead, and
[Moving from Lexbor](https://docs.parsec.tools/moving-from-lexbor/)
maps its C API call by call.

## What's next

`parsec-js` is 1.04 times as fast as oxc over all 11.6 MB of the
bench, but oxc is still ahead on most inline scripts, by about a
quarter of a microsecond on the smallest. Five rounds of changes didn't
move that past noise, so
[#190](https://github.com/parsec-html/parsec/issues/190) is closed and
the [benchmarks](https://parsec.tools/benchmarks/) show the gap on
every run.
[ROADMAP.md](https://github.com/parsec-html/parsec/blob/main/ROADMAP.md) has every milestone, and
[the roadmap page](https://parsec.tools/roadmap/) shows where each one
stands. [CHANGELOG.md](https://github.com/parsec-html/parsec/blob/main/CHANGELOG.md) has what changed in each release.

## Working on it

```sh
git clone --recurse-submodules https://github.com/parsec-html/parsec
cd parsec
cargo test
```

[CONTRIBUTING.md](https://github.com/parsec-html/parsec/blob/main/CONTRIBUTING.md) explains how a change gets in. The
most useful thing you can send is a page Parsec gets wrong. Questions go
to [Discussions](https://github.com/parsec-html/parsec/discussions),
bugs to [Issues](https://github.com/parsec-html/parsec/issues), and the
documentation lives at [docs.parsec.tools](https://docs.parsec.tools),
where every page has a link to edit it.

## Licence

Apache-2.0. See [LICENSE](https://github.com/parsec-html/parsec/blob/main/LICENSE) and [NOTICE](https://github.com/parsec-html/parsec/blob/main/NOTICE).
