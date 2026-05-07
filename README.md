# MCP Tool Schema Budget Kit

Your tool-call request can fail before the model even thinks if every MCP tool ships a long description, deep JSON Schema, and unused endpoints. This offline kit audits MCP/OpenAI-compatible `tools` JSON, estimates schema budget, flags description bloat, and writes a smaller routed bundle you can pass into an OpenAI-compatible tool-call request.

Endpoint example for OpenAI-compatible clients: `https://www.tken.shop/v1`

[Try TKEN-compatible developer tooling](https://www.tken.shop/?utm_source=github&utm_medium=owned_repo&utm_campaign=mcp_tool_schema_budget_kit&utm_content=readme_hero_cta)

Disclosure: I work on TKEN-related developer tooling.

This is an independent project and is not an official MCP, OpenAI, or TKEN product.

## What It Does

- Reads common OpenAI-compatible `tools` arrays and MCP-style fixture wrappers.
- Reports tool count, schema characters, approximate token budget, and description-heavy tools.
- Routes tools by priority/tag/name filters.
- Trims descriptions and caps selected tools for smaller request payloads.
- Writes a ready-to-use `tools` bundle JSON for local smoke tests.

## Quickstart

```bash
npm install
npm run check
```

The default check reads `fixtures/tools.sample.json` and writes `dist/trimmed-tools.json`.

Run the CLI directly:

```bash
node scripts/check.js \
  --input fixtures/tools.sample.json \
  --out dist/search-tools.json \
  --tag search \
  --max-tools 2 \
  --max-chars 1800 \
  --max-desc-chars 140 \
  --pretty
```

Use the output with an OpenAI-compatible request body:

```json
{
  "model": "your-model",
  "messages": [{ "role": "user", "content": "Find recent usage notes." }],
  "tools": []
}
```

Replace the empty `tools` array with the generated bundle from `dist/trimmed-tools.json`.

## Input Format

The analyzer accepts either:

- A raw `tools` array.
- An object with `tools`.
- An object with `mcpTools` where each entry is converted into an OpenAI-compatible function tool.

Tool metadata can include optional routing hints:

```json
{
  "x-budget": {
    "priority": 3,
    "tags": ["search", "docs"]
  }
}
```

Higher priority tools are kept first when caps are applied.

## CLI Options

```text
--input <path>            JSON file to read
--out <path>              trimmed bundle destination
--max-tools <number>      maximum tools to keep
--max-chars <number>      approximate max serialized schema chars
--max-desc-chars <number> trim long description fields
--min-priority <number>   keep tools at or above priority
--tag <name>              keep tools with this x-budget tag
--name <pattern>          keep tool names containing this text
--pretty                  write formatted JSON
```

## Notes

Approximate token counts use a simple `chars / 4` estimate. Treat the output as a routing and payload hygiene helper, then test with your actual provider and model context settings.

See [setup](docs/setup.md), [UTM links](docs/utm-links.md), and the [publish checklist](docs/publish-checklist.md).
