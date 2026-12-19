#!/usr/bin/env python3
"""Replay the Rust-compatible bodies with bounds and overflow checks.

This script intentionally accepts only the clause format in src/lib.rt. It
does not check AnTT contracts, the Rattle compiler or external Bazel imports.
"""

import argparse
import re
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]


def rust_library():
    source = (ROOT / "src/lib.rt").read_text(encoding="utf-8")
    source, attributes = re.subn(r"^#\[total\]\n", "", source, flags=re.M)
    source, clauses = re.subn(
        r"^    ensures(?: [a-z_0-9]+)? \{[^{}]*\}\n", "", source, flags=re.M
    )
    if not attributes or clauses < attributes or "ensures " in source:
        raise ValueError("Unexpected contract layout")
    return source


def run(root: Path, label: str, library: Path, capture=False):
    src = (ROOT / label / "src/main.rt").read_text(encoding="utf-8")
    if src.count("#![dialect(Rust)]") != 1:
        raise ValueError("Expected one Rust-dialect marker")
    main = root / "main.rs"
    main.write_text(src.replace("#![dialect(Rust)]", ""), encoding="utf-8")
    binary = root / "runner"
    subprocess.run(
        ["rustc", "--edition=2021", "-C", "overflow-checks=yes", "--extern",
         f"rattle_parse={library}", str(main), "-o", str(binary)], check=True,
    )
    return subprocess.run([str(binary)], check=True, capture_output=capture).stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--traces", action="store_true", help="print the JSON fixture")
    args = parser.parse_args()
    with TemporaryDirectory(prefix="ribbon-") as temp:
        root = Path(temp)
        src = root / "lib.rs"
        src.write_text(rust_library(), encoding="utf-8")
        library = root / "librattle_parse.rlib"
        subprocess.run(
            ["rustc", "--edition=2021", "--crate-name", "rattle_parse",
             "--crate-type=rlib", "-C", "overflow-checks=yes", str(src), "-o", str(library)],
            check=True,
        )
        if args.traces:
            sys.stdout.buffer.write(run(root, "examples/traces", library, capture=True))
            return
        run(root, "examples/consumer", library)
        run(root, "tests", library)


if __name__ == "__main__":
    main()
