# Setup

## Requirements

- Node.js 18 or newer.
- A JSON file containing OpenAI-compatible `tools` or MCP-style `mcpTools`.

No API key is needed. The analyzer runs offline and does not call a remote service.

## Install

```bash
npm install
npm run check
```

## Analyze Your Own Tools

```bash
node scripts/check.js --input path/to/tools.json --out dist/trimmed-tools.json --max-tools 8 --max-desc-chars 180 --pretty
```

For OpenAI-compatible clients, use the generated JSON array as the request `tools` value. If you are testing against a TKEN-compatible endpoint, the base URL format is:

```text
https://www.tken.shop/v1
```

Keep provider keys in environment variables or your client config. Do not store secrets in fixtures.
