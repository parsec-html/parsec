# Contributing to Parsec

Thanks for wanting to help. A page Parsec parses differently from a
browser, a selector it gets wrong, something Lexbor does that Parsec
can't, a fix, a faster loop: all of it is welcome, and most of it starts
with an issue.

## Before you write code

Open an issue first for anything bigger than a small fix, so we can agree
on the shape before you spend an evening on it. For questions, use
[Discussions](https://github.com/parsec-html/parsec/discussions) rather
than an issue.

If an issue is labelled `good first issue`, it's small, self-contained and
I'll help you through it.

## Where a change goes

Parsec is a set of crates, one per language, over shared plumbing. The
docs' [Architecture](https://docs.parsec.tools/architecture/#the-crates-and-how-they-fit)
page has a diagram of them and the rule they follow: each language keeps
its own tree and its own error handling, and only `parsec-base` is
shared. A change that makes one crate depend on another needs a reason
in its pull request.

Every crate is written here, the HTML parser and XPath included, so you
make your change in this repository and nowhere else. The HTML parser in
`crates/parsec` and XPath in `crates/parsec-xpath` used to be copied in
from Netweir; that stopped with
[#208](https://github.com/parsec-html/parsec/issues/208). Now it runs the
other way. Netweir dropped its copy in
[netweir#477](https://github.com/netweir/netweir/pull/477) and takes
Parsec's released crates, so a parser fix lands here first and reaches
Netweir in the next Parsec release.

## Getting it running

You need Rust 1.88 or newer. That's all.

```
git clone --recurse-submodules https://github.com/parsec-html/parsec
cd parsec
cargo test
```

Cloned without `--recurse-submodules`? The tokenizer tests read
[html5lib-tests](https://github.com/html5lib/html5lib-tests), which is a
submodule, so fetch it before you test:

```
git submodule update --init
```

The W3C XML conformance suite isn't in the repository at all: its
tarball is pinned by address and SHA-256, and
`crates/parsec-xml/scripts/fetch-xmlconf.sh` downloads it. Without it,
`cargo test` skips that suite and says so; CI always runs it.

The tree-construction tests aren't a submodule. They moved from
html5lib-tests to web-platform-tests, and the files are pinned in
`crates/parsec/tests/tree-construction`, with the WPT commit in `COMMIT`
beside them. `crates/parsec/scripts/fetch-tree-tests.sh` moves them to a
newer commit.

## Checking your change

These are what CI runs, so running them first saves a round trip. The
docs' [Testing](https://docs.parsec.tools/testing/) page
has how the spec suites, the stress tests and the real web fit together,
and the gates a release has to pass:

```
cargo fmt --all
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cargo deny check
```

The fuzz target builds on nightly with
[cargo-fuzz](https://github.com/rust-fuzz/cargo-fuzz), from
`crates/parsec`:

```
cargo +nightly fuzz run parse
```

The JavaScript lexer and parser have one each, regular expression
patterns a third and reading page state a fourth, from
`crates/parsec-js`:

```
cargo +nightly fuzz run lex
cargo +nightly fuzz run parse
cargo +nightly fuzz run regexp
cargo +nightly fuzz run data
```

So does the XML parser, from `crates/parsec-xml`:

```
cargo +nightly fuzz run xml
```

Each conformance suite writes its counts when `CONFORMANCE_DIR` is set,
and `conformance/baseline.json` holds the last release's. CI's
`conformance` job compares the two on every pull request, and a release
can't ship with any suite passing fewer cases or failing more. To see the
comparison before you push:

```
CONFORMANCE_DIR=target/conformance cargo test --workspace
scripts/conformance-gate.sh conformance/baseline.json target/conformance
```

Don't edit the baseline to make your pull request pass: it changes only
in a release pull request. If your change trades one case for a better
one, say so in the pull request; the drop shows there in red for
everyone to weigh.

A bug fix comes with the test that would have caught it. A new feature
comes with tests, and a page in the
[docs](https://docs.parsec.tools) if you'd use it from your own code.

## When a real page breaks Parsec

A page from a real site belongs to the site, so it can't go in the
repository. What can is the smallest input that still fails, and
`parsec-reduce` finds it by delta debugging: it removes tags, then
attributes, then words, then characters, for as long as the failure
still happens.

```
cargo run --release -p parsec-reduce -- page.html --check panic
```

`--check` is what failing means: `panic`, `hang:MS` (parsing takes over
MS milliseconds), `differs-from-html5ever` (the two trees differ), or
`cmd:COMMAND`, where COMMAND gets the candidate's path as `$1` and exits
non-zero while the bug is there. The result goes beside the page as
`page.reduced.html`.

Put it in `crates/parsec-web/tests/regressions/` as `<short-name>.html`,
starting with a line that says where it came from:

```
<!-- site: https://example.com/the/page; date: 2026-11-21; failed: a panic in the table code; issue: #123 -->
```

The `regressions` test parses every file there, and fails on a panic or
a parse over 10 seconds. A `<short-name>.tree` beside it, the
html5lib-tests tree dump, holds the tree to that as well;
`BLESS_REGRESSIONS=1 cargo test -p parsec-web --test regressions` writes
one from what Parsec builds now, once the fix is in.

Reduced inputs only, never whole pages, and always with the site's URL
and the date. The test refuses a file over 64 KB or one without the
header.

## Commits and pull requests

Commit subjects take a
[conventional](https://www.conventionalcommits.org/) prefix and describe
the problem rather than the action, in 72 characters or fewer:

```
fix(tree): a table inside a template lost its foster parent
feat(css): selectors could match :has() only one level down
```

The body, wrapped at 72 columns, says what was wrong and what changed.

Keep a pull request to one change. The template will ask what it fixes and
how you tested it.

## How review works

Every pull request is read in full before it merges, including the
maintainer's own; once Parsec has two maintainers, it needs an approving
review from the one who didn't write it ([GOVERNANCE.md](GOVERNANCE.md)).
A reviewer checks, in this order:

1. **It's right.** It does what the HTML Standard (or the spec in question)
   says, and a test shows it: one that fails without the change.
2. **It's safe.** No new `unsafe`, no recursion whose depth a page
   controls, and nothing whose time grows faster than the input. Anything
   that could crash or stall on hostile input is a security question (see
   [SECURITY.md](SECURITY.md)).
3. **It's not slower.** Parser changes come with before-and-after numbers
   on the benchmark corpus; a slowdown has to be worth what it buys, and
   the pull request says so.
4. **It's documented.** The wiki page for anything users can see is
   updated in the same change, and the README if a claim there changes.
5. **It's tidy.** CI is green: licence headers, formatting, clippy,
   cargo-deny and the tests on Linux, macOS and Windows.

A pull request merges once all of that holds and every review thread is
resolved. If a contributor and reviewer disagree, the reasoning goes in the
thread and the maintainer decides, as GOVERNANCE.md describes.

## The contributor licence agreement

Parsec is Apache-2.0. Netweir, which is AGPL-3.0 and also sold under a
commercial licence, is built on Parsec's crates, so code that lands here
goes there too. That only works if I can license each contribution under other
terms as well, so before your first pull request is merged you'll be asked
to agree to the [CLA](CLA.md). You keep the copyright in your work.

A check on your pull request will ask you to post one comment:

> I have read the CLA and I agree to it.

You only do this once.

## Where the docs live

At [docs.parsec.tools](https://docs.parsec.tools), built from Markdown in
[parsec-html/website](https://github.com/parsec-html/website). Every page
has a link to edit it, which opens a pull request there; for anything
bigger, open an issue first. The Rust API reference is on
[docs.rs](https://docs.rs/parsec-web).

## Being decent

Everyone taking part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security

Please don't open a public issue for a security problem. See
[SECURITY.md](SECURITY.md).
