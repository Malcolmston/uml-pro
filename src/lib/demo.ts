import type { Access, Diagram, Member } from "./uml";

const field = (name: string, type: string, access: Access = "private"): Member => ({ access, name, type });
const method = (name: string, type: string, ...params: Member["params"] & {}): Member => ({ access: "public", name, type, params });

// sample diagram used by the homepage illustration and code example
export const demo: Diagram = {
    hosts: [],
    nodes: [
        { id: "Payable", kind: "interface", level: 0, methods: [method("pay", "boolean", { name: "amount", type: "double" })] },
        {
            id: "Order", kind: "class", level: 1, tags: ["core"],
            fields: [field("id", "UUID"), field("status", "Status"), field("items", "List<Item>")],
            methods: [method("total", "double"), method("pay", "boolean", { name: "amount", type: "double" })],
        },
        { id: "Status", kind: "enum", level: 1, constants: ["OPEN", "PAID", "SHIPPED"] },
        { id: "Item", kind: "record", level: 2, tags: ["needs review"], fields: [field("name", "String"), field("price", "double")] },
    ],
    links: [
        { from: "Order", to: "Payable", type: "implements" },
        { from: "Order", to: "Item", type: "composition", label: "contains" },
        { from: "Order", to: "Status", type: "association" },
    ],
    notes: [{ id: "1", kind: "error", text: "A price should not be a double", on: "Item" }],
};
