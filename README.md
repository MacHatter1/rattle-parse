# <img src="docs/icon.svg" width="42" alt=""> Ribbon · Rattle Parse

**Compose a parser from small functions that return the next byte offset.**

Read a fixed-width record, a command argument or a hex value without mutable state or a runtime dependency on a parser framework. Ribbon is a native `.rt` library. Its public Bazel target is `@rattle_parse//:rattle_parse`.

**[Try the record parser ↗](https://machatter1.github.io/rattle-parse/)** · [API source](src/lib.rt) · [Standalone consumer](examples/consumer) · [Verification](docs/verification.md)

[![Ribbon shows a valid record, a failing hex digit and the effect of a trailing byte](docs/demo.gif)](https://machatter1.github.io/rattle-parse/)

## A parser in five steps

```rust
use rattle_parse::{byte, digits2, end, hex_byte, tag};

fn record(input: &[u8]) -> Option<(u8, u8)> {
    let start = tag(input, 0, b"v")?;
    let (version, sep) = digits2(input, start)?;
    let payload = byte(input, sep, b':')?;
    let (value, next) = hex_byte(input, payload)?;
    end(input, next)?;
    Some((version, value))
}
```

The input `v07:Af` yields `Some((7, 175))`. Each `?` propagates failure. The final `end` rejects trailing bytes, so `v07:Af!` yields `None`. Leave out that check when parsing a prefix inside a longer message.

| Step | Reads | Offset after success | Decoded value |
| --- | --- | ---: | ---: |
| `tag` | `v` | 1 | |
| `digits2` | `07` | 3 | 7 |
| `byte` | `:` | 4 | |
| `hex_byte` | `Af` | 6 | 175 |
| `end` | End of input | 6 | |

## Import from a separate project

Use x86-64 Linux with [Bazel 9.3.1 and a configured Rattle compiler](docs/verification.md#toolchain). The commands below assume `RATTLE_HOME` points at the directory containing `rattle/`. Omit the override if your Bazel configuration already provides `@rattle`.

```sh
git clone https://github.com/MacHatter1/rattle-parse.git
mkdir parse-consumer
cp -R rattle-parse/examples/consumer/. parse-consumer/
cd parse-consumer
bazel build --jobs=3 --override_module="rattle=$RATTLE_HOME/rattle" \
  //:parse_demo @rattle_parse//:rattle_parse
./bazel-bin/parse_demo
```

The only copied code is the example caller. Its own [MODULE.bazel](examples/consumer/MODULE.bazel) resolves the sibling checkout.

```starlark
module(name = "parse_consumer")

bazel_dep(name = "rattle")
bazel_dep(name = "rattle_parse", version = "0.1.0")
local_path_override(module_name = "rattle_parse", path = "../rattle-parse")
```

For an existing application, keep your module name and add the missing dependency declarations. Set the path relative to the root module. The override points at the directory with Ribbon’s `MODULE.bazel`. No registry download is required for Ribbon itself.

```starlark
load("@rattle//bazel:rules.bzl", "rattle_binary")

rattle_binary(
    name = "parse_demo",
    deps = [
        "@rattle_parse//:rattle_parse",
        "@rattle//library/std",
    ],
)
```

The [executable](examples/consumer/src/main.rt) runs nine assertions and prints the following output.

```text
v07:Af -> version 7, value 175
3 accepted, 6 rejected
```

## API

Every function starts with `input: &[u8], at: usize`. Offsets count bytes from zero. Matchers return `Some(next)`. Value parsers return `Some((value, next))`. Lookahead returns the byte only. Failure always returns `None`. To try a different parse, pass the original offset again.

| Function | Additional arguments | Success |
| --- | --- | --- |
| `peek` | | Current byte without advancing |
| `byte` | `expected: u8` | Advance one on an exact match |
| `tag` | `literal: &[u8]` | Advance by the full literal length |
| `either` | `a: u8, b: u8` | Actual matching byte and next offset |
| `range` | `lo: u8, hi: u8` | One byte in the inclusive interval and next offset |
| `digit` | | One ASCII decimal digit, decoded to 0–9 |
| `digits2` | | Exactly two decimal digits, decoded to 0–99 |
| `decimal_u8` | | A maximal run of one to three decimal digits, decoded to 0–255 |
| `hex_digit` | | One ASCII hexadecimal digit, decoded to 0–15 |
| `hex_byte` | | Two hexadecimal digits, decoded to 0–255 |
| `end` | | Return the offset only at the exact end |

`decimal_u8(b"255,9", 0)` returns `Some((255, 3))`, leaving the comma untouched. A value above 255 or a fourth consecutive digit rejects the entire token, including `0000`. For a fixed-width field use `digits2`, which consumes exactly two digits even when more follow. Hex accepts both letter cases.

A range with `lo > hi` fails. An offset past the end fails, even for an empty tag. An empty tag at a valid offset succeeds without advancing. When repeating a parser, check that its next offset is greater than its starting offset. There is no automatic whitespace handling, Unicode normalization, sign parsing or error recovery.

## Checks

Run these checks from the library root with the same toolchain.

```sh
bazel build --jobs=3 --override_module="rattle=$RATTLE_HOME/rattle" \
  //:rattle_parse //tests:check_parse //examples/traces:traces
./bazel-bin/tests/check_parse
./bazel-bin/examples/traces/traces
python3 -B scripts/check_consumer.py
```

The external check creates a temporary sibling, copies only five caller files and verifies the binary’s exact output. It needs write access beside the checkout.

On a development machine with Python 3.10+ and Rust 2021 support, run `python3 -B scripts/portable.py` for a quick behavioral check. It strips the Rattle clauses in a temporary copy, compiles the same function bodies with Rust overflow checks and runs the same examples. Only the proof-enabled Rattle build checks the contracts.

[Contract details and limits](docs/verification.md) · [AnTT specifications](specs/Lib.antt) · [Test cases](tests/src/main.rt)

## Try it in the browser

[Open Ribbon](https://machatter1.github.io/rattle-parse/) or open [index.html](index.html) offline. Start with `v07:Af` and choose **Bad hex**. The digit at offset 5 is invalid, so the two-byte read fails at its original offset 4. Try **Trailing** to see why a successful prefix does not imply a complete record.

The browser compares the byte offsets and values returned by the JavaScript model with **20 recordings** from the [native trace generator](examples/traces/src/main.rt). Other edits are marked **Custom input · JS**. To compare the checked-in records with the executable built above, run `python3 -B scripts/capture.py --check`.

The demo needs no installation. To work on it with Node 24+, run `npm test` for the model, then use `npm ci --ignore-scripts`, `npx playwright install chromium` and `npm run test:browser` to exercise the controls, mobile layouts and accessibility.

## See it in a working application

[Diamondback](https://github.com/MacHatter1/rattle-queue) uses Krait for binary job packets, Ribbon for command parsing and Coachwhip for simulator arguments. [Try to break the queue](https://machatter1.github.io/rattle-queue/).

Ribbon is an independent community project under the [MIT license](LICENSE).

---

[Three-step tour](https://machatter1.github.io/rattle-arcade/guide/#parse/1) · [Rattle Field Guide](https://machatter1.github.io/rattle-arcade/guide/)
