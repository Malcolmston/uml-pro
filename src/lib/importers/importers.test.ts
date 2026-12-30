import { expect, test } from "bun:test";
import type { LanguageId, Member } from "../uml";
import { importCode } from "./index";

// reads code and writes each class out as a few short lines
async function read(language: LanguageId, ...files: string[]) {
    const { diagram } = await importCode(files.map((code) => ({ language, code })), { hosts: [], nodes: [], links: [] });
    const field = (m: Pick<Member, "name" | "type">) => `${m.name}: ${m.type}`;
    const classes = Object.fromEntries(diagram.nodes.map((n) => [n.id, {
        kind: n.kind,
        package: n.package,
        constants: n.constants,
        fields: n.fields!.map(field),
        methods: n.methods!.map((m) => `${m.name}(${m.params!.map(field).join(", ")}): ${m.type}`),
        node: n,
    }]));
    return { classes, names: Object.keys(classes), links: diagram.links.map((l) => `${l.from} ${l.type} ${l.to}`) };
}

test("Java: annotations stay out of modifiers and types, and brackets after a name count", async () => {
    const { classes } = await read("java", `class A<T> {
        @SuppressWarnings("a static b") private Map<? extends Key, List<@NonNull Item>> items;
        int grid[], one;
        int[] f(int a[], String... rest) { class Inner { int hidden; } return null; }
    }
    interface Limits { int MAX = 5; }`);
    expect(classes.A!.fields).toEqual(["items: Map<Key, List<Item>>", "grid: int[]", "one: int"]);
    expect(classes.A!.node.fields![0]!.mods).toBeUndefined();
    expect(classes.A!.methods).toEqual(["f(a: int[], rest: String[]): int[]"]);
    expect(classes.Limits!.node.fields![0]!.mods).toEqual(["static", "final"]);
});

test("Kotlin: delegation, fun interfaces, extension functions and one-line companions", async () => {
    const { classes } = await read("kotlin", `
class Repo(private val api: Api) : Source by api {
    var count = 0
    val onDone: (Int, String) -> Unit = { _, _ -> }
    val (a, b) = pair
    fun String.isGood(n: Int): Boolean = true
}
fun interface Op { fun run(x: Int): Int }
class B { companion object { val a = 1 } }
class C
    @Inject
    constructor(private val x: Int) { fun y() {} }
`);
    expect(classes.Repo!.fields).toEqual(["api: Api", "count: int", "onDone: Object"]);
    expect(classes.Repo!.methods).toEqual(["isGood(n: int): boolean"]);
    expect(classes.Op!.kind).toBe("interface");
    expect(classes.B!.fields).toEqual(["a: int"]);
    expect(classes.C!.fields).toEqual(["x: int"]);
});

test("TypeScript: types a diagram can't show, arrow methods, accessors and intersections", async () => {
    const { classes, links } = await read("typescript", `
const pick = <T>(x: T): T => x;
type Props = Base & { size?: "sm" | "lg"; onClick: (e: Event) => void; key: keyof T };
interface Base { id: string }
class Box {
    cache = new Map<string, number>();
    run = async (id: string): Promise<void> => {};
    get value(): number { return 1; }
    set value(v: number) {}
    [Symbol.iterator]() {}
    is(x: unknown): x is Box { return true; }
}
interface Box { extra: string }
const Sub = class extends Box {};
declare class Ambient { go(x: number): this; }`);
    expect(classes.Props!.fields).toEqual(["size: Optional<String>", "onClick: Object", "key: Object"]);
    expect(classes.Box!.kind).toBe("class");
    expect(classes.Box!.fields).toEqual(["cache: Map<String, Double>", "value: double"]);
    expect(classes.Box!.methods).toEqual(["is(x: Object): boolean", "run(id: String): Promise<Void>"]);
    expect(classes.Ambient!.methods).toEqual(["go(x: double): Ambient"]);
    expect(links).toEqual(["Sub extends Box", "Props extends Base"]);
});

test("Python: typing names, property setters, overloads and unpacking", async () => {
    const { classes } = await read("python", `
class A:
    x, y = 1, 2
    pairs: Dict[str, Tuple[int, ...]]
    mode: Literal["a", "b"]
    path: Union[str, None]
    def __init__(self, *args: int, **kwargs: str):
        self.a, self.b = 1, 2
        def inner():
            self.hidden = 1
    @property
    def full(self) -> str: ...
    @full.setter
    def full(self, v: str) -> None: ...
    @overload
    def get(self, k: int) -> int: ...
    def get(self, k, *rest: int, **more: str) -> bool: ...
class Color(Enum):
    RED = 1
    _ignore_ = []
`);
    expect(classes.A!.fields).toEqual(["x: Object", "y: Object", "pairs: Map<String, List<Integer>>", "mode: String", "path: Optional<String>", "a: Object", "b: Object", "full: String"]);
    expect(classes.A!.methods).toEqual(["get(k: Object, rest: int, more: String): boolean"]);
    expect(classes.Color!.constants).toEqual(["RED"]);
});

test("C#: partial classes, nested namespaces, params, events and primary constructors", async () => {
    const { classes } = await read("csharp", `
namespace Acme { namespace Web { public partial class A { private int id; public int Id { get; set; } public event Action Changed; } } }`,
    `namespace Acme.Web; public partial class A { void F(int a, params string[] names) {} }
public class B(ILogger<B> log) : A(log) { public (int x, int y) Pair; }`);
    expect(classes.A!.package).toBe("acme.web");
    expect(classes.A!.fields).toEqual(["id: int", "Changed: Action"]);
    expect(classes.A!.methods).toEqual(["f(a: int, names: String[]): void"]);
    expect(classes.B!.fields).toEqual(["Pair: Object"]);
});

test("C++: export macros, templates, typedefs and specializations", async () => {
    const { classes, names } = await read("cpp", `
class MY_API Widget : public Base {
    Q_OBJECT
public:
    MY_API explicit Widget(int x);
    template <class... Args> T* emplace(Args&&... args);
    auto begin() const -> Iter;
    std::function<void(int)> done;
    const char* name;
    void (*callback)(int);
    int a = 0, *b, c[3];
};
typedef struct { int x; } Point;
template <> class Widget<bool> { int spec; };`);
    expect(names).toEqual(["Widget", "Point"]);
    expect(classes.Widget!.fields).toEqual(["done: Object", "name: String", "callback: Object", "a: int", "b: int", "c: int[]"]);
    expect(classes.Widget!.methods).toEqual(["emplace(args: Args): T", "begin(): Iter"]);
});

test("Go: methods in another file, functional options and types that aren't structs", async () => {
    const { classes } = await read("go", `package a
type Server struct { ch chan<- int; buf [4]byte; on func(int) error; _ int }
type ID string
type State int
const ( StateOn State = iota; _; StateOff )
const Other = 1`, `package a
func (s *Server) Start(opts ...Option) (err error) { return nil }
func (i ID) Len() int { return 0 }`.replace("func (i", "type Unused func()\nfunc (i"));
    expect(classes.Server!.fields).toEqual(["ch: Object", "buf: List<Byte>", "on: Object"]);
    expect(classes.Server!.methods).toEqual(["start(opts: List<Option>): error"]);
    expect(classes.State!.constants).toEqual(["On", "Off"]);
});

test("Rust: lifetimes, tuple structs, closures and impls in another file", async () => {
    const { classes } = await read("rust", `
pub struct P<'a, T> { base: Url, f: Box<dyn Fn(i32) -> T + Send + 'static>, map: HashMap<&'a str, Foo<'a, T>>, t: (i32, u8) }
pub struct Meters(pub f64);`, `
impl<'a, T> P<'a, T> { fn go(self: Box<Self>, (a, b): (i32, i32)) -> Result<(), E> {} }`);
    expect(classes.P!.fields).toEqual(["base: Url", "f: Object", "map: Map<String, Foo<T>>", "t: Object"]);
    expect(classes.P!.methods).toEqual(["go(arg1: Object): Result<Void, E>"]);
    expect(classes.Meters!.fields).toEqual(["value: double"]);
});

test("Swift: extensions, function types, and raw strings that used to spoil later files", async () => {
    const code = `
struct A { let id: UUID, n: Int
    var name = "x"
    var on: ((Int) -> Void)?
    static func == (l: A, r: A) -> Bool { true }
    func ok() { let r = text.range(of: #"^[A-Z"]+$"#) }
}
extension A: P { func more() -> (Int, Int) { (1, 2) } }
extension String { func outside() {} }
struct After { var x: Int }`;
    const once = await read("swift", code);
    expect(once.names).toEqual(["A", "After"]);
    expect(once.classes.A!.fields).toEqual(["id: UUID", "n: int", "name: String", "on: Optional<Object>"]);
    expect(once.classes.A!.methods).toEqual(["ok(): void", "more(): Object"]);
    expect((await read("swift", code, code)).names).toEqual(["A", "After"]);
});

test("PHP: traits, documented arrays, self and constants in enums", async () => {
    const { classes, links } = await read("php", `<?php
namespace App;
trait Stamps { protected ?string $at; public function touch(): void {} }
class A { use Stamps;
    /** @var array<string, int> */
    private array $map = [];
    const NAME = 'x';
    /** @return array<int, array<string, Foo>> */
    public function deep(int|false $x, callable $fn): array {}
    public static function make(): static {}
}
enum Suit: string {
    case Hearts = 'H';
    const Wild = self::Hearts;
    public function label(): string { return ''; }
}
`);
    expect(classes.A!.fields).toEqual(["map: Map<String, Integer>", "NAME: String"]);
    expect(classes.A!.methods).toEqual(["deep(x: Optional<Integer>, fn: Object): Map<Integer, Map<String, Foo>>", "make(): A"]);
    expect(classes.Suit!.methods).toEqual(["label(): String"]);
    expect(links).toEqual(["A extends Stamps"]);
});

test("Ruby: reopened classes, class << self, private forms and operators", async () => {
    const { classes } = await read("ruby", `
class A
  attr_reader :name
  class << self
    def build(*, key:) = new
  end
  def initialize; @lines ||= []; @a, @b = 1, 2; end
  def name=(v); end
  def ==(other); end
  def go; end
  private def one; end
  private :go
end`, `
class A
  def later; end
end
Failure = Class.new(StandardError)
class Pt < Struct.new(:x, :y); end`);
    expect(classes.A!.fields.map((f) => f.split(":")[0])).toEqual(["name", "lines", "a", "b"]);
    expect(classes.A!.node.methods!.map((m) => `${m.access} ${m.name}`)).toEqual(["public build", "private go", "private one", "public later"]);
    expect(classes.Failure!.kind).toBe("class");
    expect(classes.Pt!.fields).toHaveLength(2);
});

test("code with mistakes in it still gives what can be read", async () => {
    expect((await read("java", "class A { int x; void f( { if (x }\n String name; }\nclass B extends A { int y; }")).names).toEqual(["A", "B"]);
    expect((await read("csharp", "namespace N { class A { int x; void F() { if (x) {")).names).toEqual(["A"]);
    expect((await read("typescript", "class A { x: number; f( { } y: string; }\nclass B extends A { z = ; }")).names).toEqual(["A", "B"]);
    for (const language of ["python", "ruby", "go", "rust", "swift", "php", "kotlin", "cpp", "javascript"] as const) await read(language, "class { ((( ]] <");
});
