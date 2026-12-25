# Whitespace Squeezer

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/ouwenshen8-lab/whitespace-squeezer/rank.svg)](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/ouwenshen8-lab/whitespace-squeezer/reward.svg)](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)

Entry for the make.fun competition [Whitespace Squeezer: fastest Node 22 normalizer](https://make.fun/c/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36).

`main.ts` (Node.js 22, standard library only) reads the single
`/input/<id>.in` file and writes `/output/<id>.out`: every run of
spaces/tabs between content becomes one space, blank runs at line
starts/ends are removed, LFs and every other byte are preserved
exactly. `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` override the
directories.

## Approach

The output is never longer than the input, so compaction happens in
place in the input `Buffer` — no decoding (UTF-8 bytes, BOM and
Unicode spaces pass through untouched; only `0x20`/`0x09` are blanks
and only `0x0A` ends a line), no second allocation, one
`readFileSync` and one `writeFileSync`.

Two passes share a three-state machine (line start / in content /
space owed), and a sample of the first 64 KiB counts "bad" blank
runs (tabs, runs of 2+, line-edge runs) to pick between them:

- **Dense** (tabs, tables, short words): one tight byte loop.
- **Sparse** (clean prose, long lines): scan stretches that need no
  change — content bytes plus single internal spaces — and copy each
  stretch whole with `copyWithin` (manual copy under 24 bytes).

Built in measured iterations: a plain in-place byte loop, then the
adaptive dense/sparse pair (about 8% faster overall across the
2.8 MB practice file and 4 MB synthetic mixes of each hidden-test
kind, roughly 2x faster on clean/long-line text), then a while-loop
dense pass (about 8% faster again on dense text). All six public
examples match byte for byte, as do 300 randomized fuzz inputs
(including empty, BOM, Unicode spaces and 200k-scale runs) against a
split/join oracle.
