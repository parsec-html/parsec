// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 James Conway

//! `conformance/diagnostics.json` lists every parse error the tokenizer
//! and the tree builder can report, each with the smallest input known to
//! report it. The docs' diagnostics reference is built from it, so it has
//! to be complete and right:
//!
//! - each entry's example, parsed as the entry says, reports its code;
//! - every code reported for any html5lib tree-construction or tokenizer
//!   input is listed;
//! - every code written in `src/tokenizer.rs` and `src/tree.rs` is listed,
//!   and every listed code is written there, so a new or renamed error
//!   can't be left out, nor a removed one left in;
//! - a code the HTML Standard names links to its definition there.

use std::collections::BTreeSet;

use parsec::{Ns, Options, parse_fragment_with, parse_with};
use serde_json::Value;

mod inputs;

const SPEC: &str = "https://html.spec.whatwg.org/multipage/parsing.html#parse-error-";

/// Kebab-case strings in the two files that aren't error codes.
const NOT_CODES: &[&str] = &[
    "attribute-name",
    "unquoted-attribute-value",
    "xml-stylesheet",
];

fn table() -> Vec<Value> {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../conformance/diagnostics.json"
    );
    serde_json::from_str::<Value>(&std::fs::read_to_string(path).unwrap())
        .unwrap()
        .as_array()
        .unwrap()
        .clone()
}

fn codes(data: &str, fragment: Option<(Ns, &str)>, scripting: bool) -> Vec<String> {
    let options = Options {
        errors: true,
        scripting,
        ..Options::default()
    };
    let doc = match fragment {
        Some((ns, context)) => parse_fragment_with(data, ns, context, options),
        None => parse_with(data, options),
    };
    doc.map(|d| d.errors().iter().map(|e| e.code.to_string()).collect())
        .unwrap_or_default()
}

fn listed() -> BTreeSet<String> {
    table()
        .iter()
        .map(|e| e["code"].as_str().unwrap().to_string())
        .collect()
}

#[test]
fn each_example_reports_its_code() {
    let mut wrong = Vec::new();
    for entry in table() {
        let code = entry["code"].as_str().unwrap();
        let fragment = entry["fragment"].as_object().map(|f| {
            let ns = match f["namespace"].as_str().unwrap() {
                "html" => Ns::Html,
                "svg" => Ns::Svg,
                "math" => Ns::MathMl,
                other => panic!("{code}: namespace {other}"),
            };
            (ns, f["element"].as_str().unwrap())
        });
        let found = codes(
            entry["example"].as_str().unwrap(),
            fragment,
            entry["scripting"].as_bool().unwrap(),
        );
        if !found.iter().any(|c| c == code) {
            wrong.push(format!("{code}: its example reports {found:?}"));
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}

#[test]
fn the_codes_are_sorted_unique_and_linked_where_the_standard_names_them() {
    let table = table();
    let names: Vec<&str> = table.iter().map(|e| e["code"].as_str().unwrap()).collect();
    let mut sorted = names.clone();
    sorted.sort_unstable();
    sorted.dedup();
    assert_eq!(names, sorted, "sorted, each once");
    for entry in &table {
        let code = entry["code"].as_str().unwrap();
        let spec = entry["spec"].as_str();
        if entry["standard"].as_bool().unwrap() {
            assert_eq!(spec, Some(format!("{SPEC}{code}").as_str()), "{code}");
        } else {
            assert_eq!(spec, None, "{code}: only the Standard's codes link to it");
        }
    }
}

#[test]
fn every_code_the_html5lib_inputs_report_is_listed() {
    let listed = listed();
    let mut missing = BTreeSet::new();
    for case in inputs::tree_inputs() {
        for scripting in [false, true] {
            let fragment = case
                .fragment
                .as_ref()
                .map(|(ns, context)| (*ns, context.as_ref()));
            for code in codes(&case.data, fragment, scripting) {
                if !listed.contains(&code) {
                    missing.insert(code);
                }
            }
        }
    }
    for data in inputs::tokenizer_inputs() {
        for code in codes(&data, None, false) {
            if !listed.contains(&code) {
                missing.insert(code);
            }
        }
    }
    assert!(
        missing.is_empty(),
        "reported but not in conformance/diagnostics.json: {missing:?}"
    );
}

#[test]
fn the_listed_codes_are_the_codes_in_the_source() {
    let mut written = BTreeSet::new();
    for file in ["src/tokenizer.rs", "src/tree.rs"] {
        let src =
            std::fs::read_to_string(format!("{}/{file}", env!("CARGO_MANIFEST_DIR"))).unwrap();
        // The text between each quote and the next. A char literal such
        // as b'"' would throw off taking every other piece, and a span
        // between two strings never looks like a code.
        let quotes: Vec<usize> = src.match_indices('"').map(|(i, _)| i).collect();
        for pair in quotes.windows(2) {
            let piece = &src[pair[0] + 1..pair[1]];
            let kebab = piece.contains('-')
                && piece
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '.')
                && !piece.starts_with('-')
                && !piece.ends_with('-');
            if kebab && !NOT_CODES.contains(&piece) {
                written.insert(piece.to_string());
            }
        }
    }
    let listed = listed();
    let unlisted: Vec<_> = written.difference(&listed).collect();
    let stale: Vec<_> = listed.difference(&written).collect();
    assert!(
        unlisted.is_empty(),
        "written in the source but not listed: {unlisted:?}"
    );
    assert!(stale.is_empty(), "listed but not in the source: {stale:?}");
}
