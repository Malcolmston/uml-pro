import type { Diagram, Member, Modifier, Access } from "./uml";

const f = (access: Access, name: string, type: string, ...mods: Modifier[]): Member => ({ access, name, type, mods });
const m = (access: Access, name: string, params: string, type: string, ...mods: Modifier[]): Member => ({
    access, name, type, mods, params: params ? params.split("; ").map((p) => { const [n, t] = p.split(": "); return { name: n!, type: t! }; }) : [],
});

// one of everything, for the tests
export const sample: Diagram = {
    hosts: [],
    nodes: [
        { id: "Named", kind: "interface", level: 0, package: "com.acme.core", methods: [m("public", "displayName", "", "String")] },
        { id: "Payable", kind: "interface", level: 1, package: "com.acme.core", methods: [m("public", "pay", "amount: double; role: Role", "boolean")] },
        {
            id: "Person", kind: "abstract", level: 1, package: "com.acme.core",
            fields: [f("protected", "name", "String", "final"), f("private", "age", "int")],
            methods: [
                m("public", "displayName", "", "String"), m("public", "describe", "", "String", "abstract"),
                m("public", "greet", "other: Person", "void"), m("protected", "tag", "", "Optional<String>"),
            ],
        },
        {
            id: "Employee", kind: "class", level: 2, package: "com.acme.staff",
            fields: [
                f("private", "badge", "UUID", "final"), f("public", "role", "Role"), f("private", "address", "Address"),
                f("private", "reports", "List<Employee>"), f("private", "scores", "Map<String, Integer>"), f("public", "active", "boolean"),
                f("private", "tags", "Set<String>"), f("public", "hiredAt", "Instant"),
                f("public", "MAX_REPORTS", "int", "static", "final"), f("private", "count", "long", "static"),
            ],
            methods: [
                m("public", "describe", "", "String"), m("public", "pay", "amount: double; role: Role", "boolean"),
                m("public", "find", "query: String", "List<Employee>"), m("public", "find", "query: String; limit: int", "List<Employee>"),
                m("private", "audit", "in: String; type: int[]", "void"), m("public", "create", "name: String", "Employee", "static"),
                m("package", "lookup", "", "Map<String, List<Integer>>"),
            ],
        },
        { id: "Manager", kind: "class", level: 3, package: "com.acme.staff", fields: [f("public", "budget", "double")], methods: [m("public", "describe", "", "String"), m("public", "boss", "", "Named")] },
        {
            id: "Address", kind: "record", level: 2, package: "com.acme.core",
            fields: [f("private", "city", "String", "final"), f("private", "zip", "String", "final")],
            methods: [m("public", "displayName", "", "String")],
        },
        { id: "Role", kind: "enum", level: 2, package: "com.acme.core", constants: ["ADMIN", "TEAM_LEAD"] },
        { id: "Audited", kind: "annotation", level: 0, package: "com.acme.core", fields: [f("public", "reason", "String", "final")] },
        { id: "Blank", kind: "class", level: 0 },
    ],
    links: [
        { from: "Payable", to: "Named", type: "extends" },
        { from: "Person", to: "Named", type: "implements" },
        { from: "Employee", to: "Person", type: "extends" },
        { from: "Employee", to: "Payable", type: "implements" },
        { from: "Manager", to: "Employee", type: "extends" },
        { from: "Address", to: "Named", type: "implements" },
        { from: "Employee", to: "Address", type: "composition" },
        { from: "Employee", to: "Role", type: "association" },
    ],
};
