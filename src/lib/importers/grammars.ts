import type { LanguageId } from "../uml";
import core from "../../../node_modules/web-tree-sitter/tree-sitter.wasm" with { type: "file" };
import cpp from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-cpp.wasm" with { type: "file" };
import csharp from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-c_sharp.wasm" with { type: "file" };
import go from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-go.wasm" with { type: "file" };
import java from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-java.wasm" with { type: "file" };
import javascript from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-javascript.wasm" with { type: "file" };
import kotlin from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-kotlin.wasm" with { type: "file" };
import php from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-php.wasm" with { type: "file" };
import python from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-python.wasm" with { type: "file" };
import ruby from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-ruby.wasm" with { type: "file" };
import rust from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-rust.wasm" with { type: "file" };
import swift from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-swift.wasm" with { type: "file" };
import plainTypescript from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-typescript.wasm" with { type: "file" };
import typescript from "../../../node_modules/tree-sitter-wasms/out/tree-sitter-tsx.wasm" with { type: "file" };

// where to get each grammar; a browser only downloads the ones it uses
export const CORE = core;
export const GRAMMARS: Record<LanguageId, string> = { java, kotlin, typescript, javascript, python, csharp, cpp, go, rust, swift, php, ruby };
// the grammar above also reads JSX, which some plain TypeScript looks like: <T>(x: T) => x
export const PLAIN_TYPESCRIPT: string = plainTypescript;
