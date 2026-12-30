Propose changes to the diagram. The person can allow or turn down each one, and the result says what happened.

Changes run in order, so a later one can use a class that an earlier one added, or the new name of one that was renamed.

- addClass and editClass: "fields" and "methods" are complete lists. When editing, give the whole new list, including the members that stay the same, or leave the list out to keep it. Constructors, getters and setters are made automatically, so leave them out.
- Types are written the Java way, such as String, int, List<Order> or Map<String, Integer>, in every language.
- "package" and "host" as an empty string take a class out of its package or host.
- Renaming a class with "newName" also updates every type, link and note that mentions it.
- moveClass: x and y are where the top left corner goes, in the same pixels as "at" in the diagram. Leave at least 40 pixels between boxes. Only move classes when the person asks about the layout.
- Links go from the child or owner to the parent or part.
- addNote with the kind "error" flags a class that has a problem; delete the note once the problem is fixed.
