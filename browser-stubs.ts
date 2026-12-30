import type { BunPlugin } from "bun";

// web-tree-sitter can also run in Node and imports "module" there; a browser never gets to that line
export default {
  name: "browser-stubs",
  setup(build) {
    build.onResolve({ filter: /^module$/ }, () => ({ path: "module", namespace: "browser-stub" }));
    build.onLoad({ filter: /.*/, namespace: "browser-stub" }, () => ({ contents: "export const createRequire = undefined;", loader: "js" }));
  },
} satisfies BunPlugin;
