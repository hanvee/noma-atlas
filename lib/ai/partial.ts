/**
 * Collects the objects of the first array in a JSON answer while it is still being written,
 * so each one can be used as soon as it is complete.
 */
export function objectReader() {
  let text = "";
  let at = 0;
  let inArray = false;
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  return {
    push(chunk: string): unknown[] {
      text += chunk;
      const objects: unknown[] = [];
      for (; at < text.length; at += 1) {
        const char = text[at];
        if (inString) {
          if (escaped) escaped = false;
          else if (char === "\\") escaped = true;
          else if (char === '"') inString = false;
          continue;
        }
        if (char === '"') inString = true;
        else if (!inArray) inArray = char === "[";
        else if (char === "{") {
          if (depth === 0) start = at;
          depth += 1;
        } else if (char === "}" && depth > 0) {
          depth -= 1;
          if (depth === 0) {
            try {
              objects.push(JSON.parse(text.slice(start, at + 1)));
            } catch {
              // A broken object is skipped; the next one may be fine.
            }
          }
        }
      }
      return objects;
    },
  };
}
