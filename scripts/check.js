#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const DEFAULTS = {
  input: "fixtures/tools.sample.json",
  out: "dist/trimmed-tools.json",
  maxTools: Infinity,
  maxChars: Infinity,
  maxDescChars: Infinity,
  minPriority: -Infinity,
  tag: "",
  name: "",
  pretty: false
};

function parseArgs(argv) {
  const args = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--pretty") {
      args.pretty = true;
    } else if (arg === "--input") {
      args.input = requireValue(arg, next);
      i += 1;
    } else if (arg === "--out") {
      args.out = requireValue(arg, next);
      i += 1;
    } else if (arg === "--max-tools") {
      args.maxTools = parseLimit(arg, next);
      i += 1;
    } else if (arg === "--max-chars") {
      args.maxChars = parseLimit(arg, next);
      i += 1;
    } else if (arg === "--max-desc-chars") {
      args.maxDescChars = parseLimit(arg, next);
      i += 1;
    } else if (arg === "--min-priority") {
      args.minPriority = parseLimit(arg, next);
      i += 1;
    } else if (arg === "--tag") {
      args.tag = requireValue(arg, next);
      i += 1;
    } else if (arg === "--name") {
      args.name = requireValue(arg, next).toLowerCase();
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return args;
}

function requireValue(flag, value) {
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value`);
  }
  return value;
}

function parseLimit(flag, value) {
  const parsed = Number(requireValue(flag, value));
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`${flag} must be a non-negative number`);
  }
  return parsed;
}

function printHelp() {
  console.log(`MCP Tool Schema Budget Kit

Options:
  --input <path>            JSON file to read
  --out <path>              trimmed bundle destination
  --max-tools <number>      maximum tools to keep
  --max-chars <number>      approximate max serialized schema chars
  --max-desc-chars <number> trim long description fields
  --min-priority <number>   keep tools at or above priority
  --tag <name>              keep tools with this x-budget tag
  --name <pattern>          keep tool names containing this text
  --pretty                  write formatted JSON
`);
}

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function normalizeTools(input) {
  if (Array.isArray(input)) {
    return input;
  }
  if (Array.isArray(input.tools)) {
    return input.tools;
  }
  if (Array.isArray(input.mcpTools)) {
    return input.mcpTools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description || "",
        parameters: tool.inputSchema || { type: "object", properties: {} }
      },
      "x-budget": tool["x-budget"] || tool.budget || {}
    }));
  }
  throw new Error("Input JSON must be a tools array, an object with tools, or an object with mcpTools.");
}

function getFunction(tool) {
  if (tool?.type === "function" && tool.function) {
    return tool.function;
  }
  if (tool?.function) {
    return tool.function;
  }
  return tool;
}

function getMeta(tool) {
  return tool["x-budget"] || tool.function?.["x-budget"] || tool.metadata?.budget || {};
}

function priorityOf(tool) {
  const priority = Number(getMeta(tool).priority ?? 0);
  return Number.isFinite(priority) ? priority : 0;
}

function tagsOf(tool) {
  const tags = getMeta(tool).tags || [];
  return Array.isArray(tags) ? tags.map(String) : [];
}

function toolName(tool) {
  return String(getFunction(tool).name || "");
}

function trimText(value, maxChars) {
  if (typeof value !== "string" || value.length <= maxChars) {
    return value;
  }
  if (maxChars <= 1) {
    return value.slice(0, maxChars);
  }
  return `${value.slice(0, maxChars - 1).trimEnd()}…`;
}

function trimDescriptions(value, maxChars) {
  if (!Number.isFinite(maxChars)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => trimDescriptions(item, maxChars));
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  const copy = {};
  for (const [key, nested] of Object.entries(value)) {
    copy[key] = key === "description" ? trimText(nested, maxChars) : trimDescriptions(nested, maxChars);
  }
  return copy;
}

function sizeOf(value) {
  return JSON.stringify(value).length;
}

function approxTokens(chars) {
  return Math.ceil(chars / 4);
}

function analyzeTool(tool) {
  const fn = getFunction(tool);
  const serialized = JSON.stringify(tool);
  const descLength = typeof fn.description === "string" ? fn.description.length : 0;
  return {
    name: toolName(tool),
    priority: priorityOf(tool),
    tags: tagsOf(tool),
    chars: serialized.length,
    approxTokens: approxTokens(serialized.length),
    descriptionChars: descLength
  };
}

function filterAndSort(tools, args) {
  return tools
    .filter((tool) => priorityOf(tool) >= args.minPriority)
    .filter((tool) => !args.tag || tagsOf(tool).includes(args.tag))
    .filter((tool) => !args.name || toolName(tool).toLowerCase().includes(args.name))
    .sort((a, b) => priorityOf(b) - priorityOf(a) || toolName(a).localeCompare(toolName(b)));
}

function selectWithinBudget(tools, args) {
  const selected = [];
  let chars = 2;
  for (const tool of tools) {
    if (selected.length >= args.maxTools) {
      break;
    }
    const trimmed = trimDescriptions(tool, args.maxDescChars);
    const nextChars = sizeOf(selected.length ? [...selected, trimmed] : [trimmed]);
    if (nextChars > args.maxChars && selected.length > 0) {
      continue;
    }
    if (nextChars > args.maxChars) {
      continue;
    }
    selected.push(trimmed);
    chars = nextChars;
  }
  return { selected, chars };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const inputPath = path.resolve(args.input);
  const outPath = path.resolve(args.out);
  const input = readJson(inputPath);
  const tools = normalizeTools(input);
  const beforeChars = sizeOf(tools);
  const candidates = filterAndSort(tools, args);
  const { selected, chars: afterChars } = selectWithinBudget(candidates, args);
  const before = tools.map(analyzeTool);
  const after = selected.map(analyzeTool);
  const bloated = before
    .filter((tool) => tool.descriptionChars > (Number.isFinite(args.maxDescChars) ? args.maxDescChars : 240))
    .sort((a, b) => b.descriptionChars - a.descriptionChars);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(selected, null, args.pretty ? 2 : 0));

  const report = {
    input: inputPath,
    output: outPath,
    toolsBefore: tools.length,
    toolsAfter: selected.length,
    charsBefore: beforeChars,
    charsAfter: afterChars,
    approxTokensBefore: approxTokens(beforeChars),
    approxTokensAfter: approxTokens(afterChars),
    descriptionBloat: bloated.map(({ name, descriptionChars }) => ({ name, descriptionChars })),
    keptTools: after.map(({ name, priority, tags, chars, approxTokens }) => ({
      name,
      priority,
      tags,
      chars,
      approxTokens
    }))
  };

  console.log(JSON.stringify(report, null, 2));

  if (selected.length === 0) {
    throw new Error("No tools matched the requested routing and budget constraints.");
  }
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
