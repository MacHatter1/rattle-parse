# Ribbon verification

## Toolchain

The reference configuration uses x86-64 Linux, AVX2, GCC, Bazel 9.3.1, [Rattle revision 3237c14](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56) and the prebuilt compiler from the [community toolchain 0.1.0](https://github.com/rattle-tools/rattle-toolchain/releases/tag/v0.1.0). The compiler binary’s SHA-256 is `f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0`.

If you trust that release, download and check it before extracting it. The following commands run in Bash.

```sh
set -e
archive=rattle-0.1.0-linux-x86_64.tar.gz
tools=$(mktemp -d)
curl -fL "https://github.com/rattle-tools/rattle-toolchain/releases/download/v0.1.0/$archive" -o "$tools/$archive"
(
  cd "$tools"
  echo "94dc2f19f27feeee0e90350d67dbfc0f532b18d9d28e5c50a3641145bb983963  $archive" | sha256sum -c -
  tar -xzf "$archive"
  cd rattle-0.1.0-linux-x86_64
  sha256sum --quiet -c SHA256SUMS
)
export RATTLE_HOME="$tools/rattle-0.1.0-linux-x86_64"
```

Alternatively, follow the [upstream bootstrap guide](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source) at the pinned revision. Set `RATTLE_HOME` to the checkout that contains the `rattle/` subdirectory. The first Bazel build resolves dependencies and checks the logic and standard library. Use a private build cache and trusted inputs.

## What the library promises

Every [library function](../src/lib.rt) has `#[total]` and an exact result clause, with no caller preconditions. The [Bazel rule](../BUILD.bazel) uses Rattle’s default proof mode. [The proof module](../proofs/Lib.antt) selects the standard `with_elements` tactic for arithmetic and slice lookup. No additional axioms or proof exclusions are declared.

The [mathematical model](../specs/Lib.antt) represents the input as a list and offsets as natural numbers. A successful check binds the whole option, including its value and next offset. An invalid input must produce `None`. The model can describe mathematical positions such as `at + 3` even when a machine addition would overflow. The executable only advances after a successful match.

- `peek`, `byte`, `range` and `either` require an in-bounds position for success, including when matching a zero byte.
- `tag` compares the entire literal with the prefix of the remaining bytes. It permits a zero-length match exactly at valid offsets.
- `digit`, `digits2`, `hex_digit` and `hex_byte` specify radix, digits, decoded value and consumption. The model maps a missing byte to zero, which is distinct from ASCII `0` (48) and fails numeric decoding.
- `decimal_u8` specifies every valid width, maximal consumption of a run, rejection of values above 255 and rejection of four or more digits.
- `end` succeeds precisely at the length of the input.

## What the executions establish

The [consumer](../examples/consumer) is a separate Bazel module. Its native executable imports the public target and asserts three successful and six rejected records. [The independent test executable](../tests/src/main.rt) compares both two-digit decoders with an alphabet lookup for all 65,536 possible byte pairs. It also checks every decimal string of widths one through four in a fixed frame and probes invalid offsets, binary tags, boundaries and empty slices.

The [trace generator](../examples/traces/src/main.rt) prints twenty fixed ASCII cases. The five parser calls return their ordinary options. The generator records the start of each call, its next offset and any decoded value. On failure the next offset is absent. The reported starting position belongs to the failed parser and need not identify the exact offending byte inside a multi-byte field.

Run the [documented native commands](../README.md#checks) to repeat the checks. The portable fallback can also emit JSON with `python3 -B scripts/portable.py --traces`.

The examples and tests use Rattle’s Rust dialect. Their assertions exercise chosen behaviors. The library contracts do not establish a theorem about the caller’s grammar, the browser, the machine code or physical resources. Rattle is a research preview with a documented [trust model](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).
