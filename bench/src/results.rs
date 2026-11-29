// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 James Conway

//! `--json PATH`: every figure a run prints, also written to PATH as JSON
//! when the run ends, with the machine, the load and the versions, so a
//! page that quotes the numbers can read them instead of copying them.

use std::process::Command;
use std::sync::Mutex;

/// Bumped whenever a field changes meaning or goes away.
const SCHEMA: u32 = 1;

static FIGURES: Mutex<Vec<serde_json::Value>> = Mutex::new(Vec::new());

/// One measured figure. `bench` is the mode (`html`, `css-parse`, ...),
/// `source` what was measured (a page, a stylesheet, "all real pages"),
/// `bytes` its size (or, for URLs, how many), `metric` the unit of `value`.
pub fn record(bench: &str, source: &str, bytes: usize, parser: &str, metric: &str, value: f64) {
    FIGURES.lock().unwrap().push(serde_json::json!({
        "bench": bench,
        "source": source,
        "bytes": bytes,
        "parser": parser,
        "metric": metric,
        "value": value,
    }));
}

/// Where `--json` asked for the figures, and the arguments the run had.
static TARGET: Mutex<Option<(String, Vec<String>)>> = Mutex::new(None);

/// Writes the figures to its path when it's dropped at the end of
/// `main`, whichever mode ran and wherever it returned.
pub struct Output;

impl Output {
    pub fn new(path: Option<String>, args: Vec<String>) -> Output {
        *TARGET.lock().unwrap() = path.map(|p| (p, args));
        Output
    }
}

impl Drop for Output {
    fn drop(&mut self) {
        write();
    }
}

/// Writes the figures now, for a run about to end with
/// `std::process::exit`, which skips `Output`'s drop. Writes once.
pub fn write() {
    let Some((path, args)) = TARGET.lock().unwrap().take() else {
        return;
    };
    let json = serde_json::json!({
        "schema": SCHEMA,
        "date": run(&["date", "-u", "+%Y-%m-%dT%H:%M:%SZ"]),
        "args": args,
        "commit": env!("PARSEC_COMMIT"),
        "rustc": env!("RUSTC_VERSION"),
        "machine": machine(),
        "load_average": load_average(),
        "versions": {
            "lexbor": env!("LEXBOR_VERSION"),
            "html5ever": env!("HTML5EVER_VERSION"),
            "ada": env!("ADA_VERSION"),
            "cssparser": env!("CSSPARSER_VERSION"),
            "oxc_parser": env!("OXC_VERSION"),
            "swc_ecma_parser": env!("SWC_VERSION"),
        },
        "figures": *FIGURES.lock().unwrap(),
    });
    std::fs::write(&path, serde_json::to_string_pretty(&json).unwrap() + "\n")
        .unwrap_or_else(|e| panic!("writing {path}: {e}"));
}

/// A command's output, trimmed, or "" if it didn't run.
fn run(cmd: &[&str]) -> String {
    Command::new(cmd[0])
        .args(&cmd[1..])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default()
}

fn machine() -> serde_json::Value {
    let (cpu, memory, os) = if cfg!(target_os = "macos") {
        (
            run(&["sysctl", "-n", "machdep.cpu.brand_string"]),
            run(&["sysctl", "-n", "hw.memsize"]),
            format!("macOS {}", run(&["sw_vers", "-productVersion"])),
        )
    } else {
        let field = |file: &str, key: &str| {
            std::fs::read_to_string(file)
                .unwrap_or_default()
                .lines()
                .find_map(|l| l.strip_prefix(key))
                .map(|v| v.trim_start_matches([' ', '\t', ':']).trim().to_string())
                .unwrap_or_default()
        };
        let kb: u64 = field("/proc/meminfo", "MemTotal")
            .trim_end_matches(" kB")
            .parse()
            .unwrap_or(0);
        (
            field("/proc/cpuinfo", "model name"),
            (kb * 1024).to_string(),
            format!("{} {}", std::env::consts::OS, run(&["uname", "-r"])),
        )
    };
    serde_json::json!({
        "cpu": cpu,
        "cores": std::thread::available_parallelism().map_or(1, |n| n.get()),
        "memory_bytes": memory.parse::<u64>().unwrap_or(0),
        "os": os,
        "arch": std::env::consts::ARCH,
    })
}

/// The 1, 5 and 15 minute load averages when the run ended.
fn load_average() -> Vec<f64> {
    let text = if cfg!(target_os = "macos") {
        run(&["sysctl", "-n", "vm.loadavg"])
    } else {
        std::fs::read_to_string("/proc/loadavg").unwrap_or_default()
    };
    text.trim_matches(|c| c == '{' || c == '}' || c == ' ')
        .split_whitespace()
        .take(3)
        .filter_map(|v| v.parse().ok())
        .collect()
}
