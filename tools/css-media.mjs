// Replaces named breakpoints in a style sheet: `@media (--bp-medium)` becomes `@media (min-width: 768px)`.
// The narrowest layout comes first, outside every breakpoint, then the breakpoints from the smallest to the widest. Whatever could
// break this order stops the build: an unknown name, a width by hand, a block out of order, a rule outside after the first breakpoint,
// a condition that also holds without its breakpoint, another style sheet.

function need(holds, words) {
  if (!holds) throw new Error(`style sheet: ${words}`);
}

// The same text, as long as before, with comments blank and with strings and addresses as x and escapes as \\, so that no sign in them counts.
function bare(css) {
  return css.replace(/\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*(?:"|$|(?=\n))|'(?:\\[\s\S]|[^'\\\n])*(?:'|$|(?=\n))|\burl\(\s*[^"'\s)][^)]*(?:\)|$)|\\[\s\S]/giu, (found) => {
    if (found.startsWith("/*")) {
      need(found.length >= 4 && found.endsWith("*/"), "a comment without its end");
      return " ".repeat(found.length);
    }
    if (/^["']/u.test(found)) need(found.length >= 2 && found.endsWith(found[0]), "a string without its end");
    if (/^url/iu.test(found)) need(found.endsWith(")"), "an address without its end");
    return (found.startsWith("\\") ? "\\" : "x").repeat(found.length);
  });
}

// `breakpoints` is the constant of that name in packages/tokens/dist/tokens.js.
export function resolveMedia(css, breakpoints) {
  const known = new Map(breakpoints.map((one) => [`--bp-${one.name}`, one]));
  const text = bare(css);
  const changes = [];
  let depth = 0;
  let within = null; // the depth of the open breakpoint block
  let widest = 0; // the breakpoint reached so far, in px
  let start = 0;

  const outside = (words) => {
    need(!words.includes("--bp-"), "a breakpoint outside a media condition");
    if (words.trim() !== "") need(within !== null || widest === 0, "a rule after the first breakpoint and outside it");
  };
  // True when this condition opens a breakpoint block.
  const media = (condition, place) => {
    const names = [...condition.matchAll(/\(\s*(--[\w-]+)\s*\)/gu)];
    for (const found of names) {
      need(known.has(found[1]), "an unknown name in a media condition");
      changes.push([place + found.index, found[0].length, known.get(found[1]).query]);
    }
    const rest = condition.replace(/\(\s*--[\w-]+\s*\)/gu, "()");
    need(!/width|inline-size|--/iu.test(rest), "a width by hand in a media condition");
    if (names.length === 0) return false;
    if (/^\s*not\s*\(\)\s*$/iu.test(rest)) {
      need(widest === 0, "the narrow layout in or after a breakpoint");
      return false;
    }
    need(names.length === 1 && !/\b(?:not|or)\b|,/iu.test(rest), "a breakpoint that is negated or one of several in a media condition");
    const { px } = known.get(names[0][1]);
    need(within === null, "a breakpoint in a breakpoint");
    need(px >= widest, "breakpoints out of order");
    widest = px;
    return true;
  };

  for (let place = 0; place <= text.length; place += 1) {
    const sign = text[place] ?? ";"; // the end of the sheet ends its last rule
    if (sign !== "{" && sign !== "}" && sign !== ";") continue;
    const words = text.slice(start, place);
    need(!/^\s*@(?:import\b|[^]*\\)/iu.test(words), "another style sheet, or an escape in an at-rule");
    if (sign === "{") {
      const found = /^\s*@media\b/iu.exec(words);
      if (found && media(words.slice(found[0].length), start + found[0].length)) within = depth;
      else outside(found ? "@media" : words);
      depth += 1;
    } else {
      outside(words);
      if (sign === "}") {
        depth -= 1;
        need(depth >= 0, "an end without its block");
        if (within === depth) within = null;
      }
    }
    start = place + 1;
  }
  need(depth === 0, "a block without its end");

  let resolved = "";
  let done = 0;
  for (const [place, length, query] of changes) {
    resolved += css.slice(done, place) + query;
    done = place + length;
  }
  return resolved + css.slice(done);
}
