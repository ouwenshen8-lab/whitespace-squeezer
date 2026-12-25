// Whitespace Squeezer: collapse runs of space/tab to one space,
// trim blanks at line starts/ends, keep LFs and every other byte.
// Single in-place pass over the raw bytes: the output is never longer
// than the input, so compaction happens in the input buffer itself.
// Only 0x20 and 0x09 are blanks and only 0x0A ends a line; all other
// bytes (UTF-8 sequences, BOM, Unicode spaces) pass through untouched.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + "/" + name);

// State: 0 = at line start (nothing emitted on this line yet),
// 1 = inside line content, 2 = blank run seen after content (one
// space is owed if more content follows on this line).
// Two passes share that state machine; a sample of the first 64 KiB
// picks between them, because which is faster depends on the text:
//  - dense: one tight loop over every byte (tabs, tables, short
//    words: bad blank runs everywhere);
//  - sparse: scan stretches that need no change (content bytes and
//    single internal spaces) and copy each stretch whole with
//    copyWithin (clean prose, long lines: almost nothing to fix).
// Measured locally on 4 MB synthetic mixes plus the 2.8 MB practice
// file, the adaptive choice beat either pass alone by about 8%.
const n = buf.length;

function dense(): number {
  // While-loop with post-increment read measured ~8% faster than the
  // equivalent for-loop on the practice file and dense synthetic mixes.
  // w stays a local (returned at the end) rather than a module-level
  // captured variable: the hot loop writes it for nearly every byte.
  let w = 0;
  let state = 0;
  let i = 0;
  while (i < n) {
    const b = buf[i++];
    if (b > 32) {
      if (state !== 1) {
        if (state === 2) buf[w++] = 32;
        state = 1;
      }
      buf[w++] = b;
    } else if (b === 32 || b === 9) {
      if (state === 1) state = 2;
    } else if (b === 10) {
      state = 0;
      buf[w++] = 10;
    } else {
      // Other control bytes (VT, FF, ...) are ordinary content.
      if (state !== 1) {
        if (state === 2) buf[w++] = 32;
        state = 1;
      }
      buf[w++] = b;
    }
  }
  return w;
}

function sparse(): number {
  let w = 0;
  let state = 0;
  let i = 0;
  while (i < n) {
    const b = buf[i];
    if (b === 32 || b === 9) {
      if (state === 1) state = 2;
      i++;
      continue;
    }
    if (b === 10) {
      state = 0;
      buf[w++] = 10;
      i++;
      continue;
    }
    // Stretch [i, j) that is already correct as it stands: content
    // bytes and single spaces between content bytes.
    let j = i + 1;
    while (j < n) {
      const c = buf[j];
      if (c === 32) {
        const d = j + 1 < n ? buf[j + 1] : 10;
        if (d === 32 || d === 9 || d === 10) break;
        j += 2;
        continue;
      }
      if (c === 9 || c === 10) break;
      j++;
    }
    if (state === 2) buf[w++] = 32;
    state = 1;
    if (w !== i) {
      if (j - i < 24) {
        let k = i;
        while (k < j) buf[w + k - i] = buf[k++];
      } else {
        buf.copyWithin(w, i, j);
      }
    }
    w += j - i;
    i = j;
  }
  return w;
}

// Count "bad" blank runs (tab, run of 2+, or at a line edge) in a
// sample; sparse wins only when they are rare. Small files go dense
// directly so the sample never costs as much as the work itself.
let sparseWins = false;
if (n >= 262144) {
  const sample = Math.min(n, 65536);
  let bad = 0;
  let state = 0;
  let prevBlank = false;
  for (let i = 0; i < sample; i++) {
    const b = buf[i];
    if (b === 32 || b === 9) {
      if (!prevBlank) {
        if (state !== 1 || b === 9) {
          bad++;
        } else {
          const d = i + 1 < n ? buf[i + 1] : 10;
          if (d === 32 || d === 9 || d === 10) bad++;
        }
        // bad only grows, so once it reaches the sparse threshold
        // the verdict is dense; stop sampling instead of scanning
        // the rest of the 64 KiB for nothing.
        if (bad * 24 >= sample) break;
      }
      prevBlank = true;
    } else if (b === 10) {
      state = 0;
      prevBlank = false;
    } else {
      state = 1;
      prevBlank = false;
    }
  }
  sparseWins = bad * 24 < sample;
}
const w = sparseWins ? sparse() : dense();

writeFileSync(outDir + "/" + name.replace(/\.in$/, ".out"), buf.subarray(0, w));
