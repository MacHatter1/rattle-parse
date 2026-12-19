#!/usr/bin/env python3
"""Build the real sample outside this checkout, using its public Bazel dependency."""

import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / "examples" / "consumer"
FILES = (".bazelrc", ".bazelversion", "BUILD.bazel", "MODULE.bazel", "src/main.rt")
EXPECTED = "v07:Af -> version 7, value 175\n3 accepted, 6 rejected\n"


def prepare(folder):
    for name in FILES:
        target = folder / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(SAMPLE / name, target)
    # A checkout renamed by the caller still needs to be the actual dependency.
    manifest = folder / "MODULE.bazel"
    if ROOT.name != "rattle-parse":
        manifest.write_text(
            manifest.read_text().replace('"../rattle-parse"', json.dumps("../" + ROOT.name))
        )


def main():
    command = ["bazel", "--batch", "build", "--jobs=3"]
    if os.environ.get("RATTLE_HOME"):
        module = Path(os.environ["RATTLE_HOME"]).resolve() / "rattle"
        command.append(f"--override_module=rattle={module}")
    command.extend(["//:parse_demo", "@rattle_parse//:rattle_parse"])
    with TemporaryDirectory(dir=ROOT.parent, prefix="ribbon-consumer-") as temp:
        folder = Path(temp)
        prepare(folder)
        subprocess.run(command, cwd=folder, check=True)
        result = subprocess.run(
            ["./bazel-bin/parse_demo"], cwd=folder, check=True,
            stdout=subprocess.PIPE, text=True,
        )
        if result.stdout != EXPECTED:
            raise SystemExit(f"Unexpected output from native consumer: {result.stdout!r}")
        print(result.stdout, end="")


if __name__ == "__main__":
    main()
