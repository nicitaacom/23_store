#!/usr/bin/env python3

import re
import subprocess
import sys
from pathlib import PurePosixPath


FORBIDDEN_WORD = re.compile(r"\b" + "ap" + "p" + r"\b", re.IGNORECASE)
PATHS_WITHOUT_TERMINOLOGY_CHECK = {"AGENTS.md", "tests/utils/lint/check-terminology.py"}
DOCUMENTATION_SUFFIXES = {".md", ".mdx", ".rst", ".svg", ".txt"}
INLINE_CODE = re.compile(r"`+[^`]*`+")
URL = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)


def documentation_prose(path, text):
    if PurePosixPath(path).suffix.lower() not in DOCUMENTATION_SUFFIXES:
        return ""

    text = URL.sub(" ", text)
    text = INLINE_CODE.sub(" ", text)
    return re.sub(r"(?<!\S)(?:[\w.-]+/)+[\w./-]+", " ", text)


def main():
    staged_diff = subprocess.run(
        ["git", "diff", "--cached", "--unified=0", "--no-ext-diff", "--no-color", "--"],
        check=True,
        capture_output=True,
    ).stdout.decode(errors="replace")

    violations = []
    current_path = ""
    for line_number, line in enumerate(staged_diff.splitlines(), start=1):
        if line.startswith("+++ b/"):
            current_path = line[6:]
            continue
        if line.startswith("+") and not line.startswith("+++") and current_path not in PATHS_WITHOUT_TERMINOLOGY_CHECK:
            if FORBIDDEN_WORD.search(documentation_prose(current_path, line[1:])):
                violations.append(f"{current_path}: added line {line_number}: remove the forbidden term")

    if violations:
        print("Commit blocked by the terminology check:", file=sys.stderr)
        print("\n".join(violations), file=sys.stderr)
        print("Update the added lines, then commit again.", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
