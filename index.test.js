const assert = require("assert");
const fs = require("fs");
const path = require("path");
const os = require("os");

// Re-implement pure functions from index.js for testing
const PATTERNS = [
  /process\.env\.([A-Z_][A-Z0-9_]*)/g,
  /process\.env\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g,
  /os\.environ\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g,
  /os\.environ\.get\(['"]([A-Z_][A-Z0-9_]*)['"]/g,
  /os\.getenv\(['"]([A-Z_][A-Z0-9_]*)['"]/g,
  /ENV\[['"]([A-Z_][A-Z0-9_]*)['"]\]/g,
  /env::var\(['"]([A-Z_][A-Z0-9_]*)['"]\)/g,
  /os\.Getenv\(['"]([A-Z_][A-Z0-9_]*)['"]\)/g,
  /Deno\.env\.get\(['"]([A-Z_][A-Z0-9_]*)['"]\)/g,
];

function extractEnvVars(content) {
  const vars = new Set();
  for (const pattern of PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match;
    while ((match = regex.exec(content)) !== null) {
      vars.add(match[1]);
    }
  }
  return vars;
}

function parseEnvFile(filePath) {
  const vars = new Set();
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx > 0) {
      vars.add(trimmed.slice(0, eqIdx).trim());
    }
  }
  return vars;
}

let pass = 0;
let fail = 0;

function test(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  PASS: ${name}`);
  } catch (e) {
    fail++;
    console.log(`  FAIL: ${name} — ${e.message}`);
  }
}

console.log("=== extractEnvVars ===");

test("detects process.env.VAR (Node.js)", () => {
  const vars = extractEnvVars('const url = process.env.DATABASE_URL;');
  assert(vars.has("DATABASE_URL"));
});

test("detects process.env[\"VAR\"] bracket syntax", () => {
  const vars = extractEnvVars('const key = process.env["API_KEY"];');
  assert(vars.has("API_KEY"));
});

test("detects Python os.environ", () => {
  const vars = extractEnvVars('db = os.environ["DB_HOST"]');
  assert(vars.has("DB_HOST"));
});

test("detects Python os.environ.get", () => {
  const vars = extractEnvVars('port = os.environ.get("PORT", 8080)');
  assert(vars.has("PORT"));
});

test("detects Python os.getenv", () => {
  const vars = extractEnvVars('secret = os.getenv("SECRET_KEY")');
  assert(vars.has("SECRET_KEY"));
});

test("detects Ruby ENV", () => {
  const vars = extractEnvVars('token = ENV["GITHUB_TOKEN"]');
  assert(vars.has("GITHUB_TOKEN"));
});

test("detects Rust env::var", () => {
  const vars = extractEnvVars('let key = env::var("RUST_LOG").unwrap();');
  assert(vars.has("RUST_LOG"));
});

test("detects Go os.Getenv", () => {
  const vars = extractEnvVars('port := os.Getenv("PORT")');
  assert(vars.has("PORT"));
});

test("detects Deno.env.get", () => {
  const vars = extractEnvVars('const val = Deno.env.get("DENO_DIR")');
  assert(vars.has("DENO_DIR"));
});

test("finds multiple vars in same content", () => {
  const code = `
    const db = process.env.DATABASE_URL;
    const key = process.env.API_KEY;
    const port = process.env.PORT;
  `;
  const vars = extractEnvVars(code);
  assert.strictEqual(vars.size, 3);
});

test("ignores non-env code", () => {
  const vars = extractEnvVars('const x = 42; console.log("hello");');
  assert.strictEqual(vars.size, 0);
});

console.log("\n=== parseEnvFile ===");

test("parses key=value lines", () => {
  const tmpFile = path.join(os.tmpdir(), "test-env-" + Date.now());
  fs.writeFileSync(tmpFile, "DATABASE_URL=postgres://...\nAPI_KEY=abc123\n");
  const vars = parseEnvFile(tmpFile);
  assert(vars.has("DATABASE_URL"));
  assert(vars.has("API_KEY"));
  fs.unlinkSync(tmpFile);
});

test("skips comments and blank lines", () => {
  const tmpFile = path.join(os.tmpdir(), "test-env-" + Date.now());
  fs.writeFileSync(tmpFile, "# comment\n\nVALID_KEY=value\n");
  const vars = parseEnvFile(tmpFile);
  assert.strictEqual(vars.size, 1);
  assert(vars.has("VALID_KEY"));
  fs.unlinkSync(tmpFile);
});

test("returns empty set for missing file", () => {
  const vars = parseEnvFile("/nonexistent/path/.env");
  assert.strictEqual(vars.size, 0);
});

console.log(`\nResults: ${pass}/${pass + fail} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
