# UML Pro

Draw class diagrams, import code, and generate code in 12 languages: Java, Kotlin, TypeScript, JavaScript, Python, C#, C++, Go, Rust, Swift, PHP and Ruby.

## Run it

Put your Font Awesome package token in `.env` as `AUTH_TOKEN=...`, then:

```bash
bun install
bun dev          # http://localhost:3000, with /dashboard and /editor
bun test
bun run build    # the pages, in dist/
```

## The AI assistant

The AI button in the editor uses [Vercel AI Gateway](https://vercel.com/docs/ai-gateway). On Vercel it signs in by itself. To use it on your own computer, make a key in the Vercel dashboard under AI Gateway and put it in `.env` as `AI_GATEWAY_API_KEY=...`. `AI_GATEWAY_MODEL` picks another model.

There is no sign-in, so anyone who can open the site can use the assistant. Set a budget for the project under AI Gateway before the site is public.

`bun run build:vercel` puts everything Vercel needs, with the assistant's function, in `.vercel/output`.

## Where things are

- `src/index.html`, `src/dashboard.html`, `src/site`: the home page and the dashboard
- `src/editor.html`, `src/App.tsx`: the editor
- `src/assistant`: the AI assistant; its instructions and quick actions are in `prompts/`
- `src/components`: the toolbar, diagram, dialogs and code editor
- `src/lib`: the diagram model, layout, undo and saving
- `src/lib/languages`: one code generator per language
- `src/lib/importers`: one code reader per language, on top of tree-sitter

To add a language, add a generator and an importer, list them in the two `index.ts` files, and `bun test` checks that code survives a round trip.
