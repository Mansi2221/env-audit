const fs = require("fs");
const path = require("path");

/** Regex patterns for detecting environment variable access across languages */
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

/**
 * Recursively find files matching given extensions in a directory.
 * Skips hidden directories and node_modules.
 * @param {string} dir - Directory to search
 * @param {string[]} extensions - File extensions to match (without dots)
 * @returns {string[]} Array of matching file paths
 */
function findFiles(dir, extensions) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const skipDirs = ["node_modules", "vendor", "dist", "build", "__pycache__", ".git"];
    if (entry.name.startsWith(".") || skipDirs.includes(entry.name)) continue;

    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      results.push(...findFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(`.${ext}`))) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Extract environment variable names from source code content.
 * @param {string} content - Source code to scan
 * @returns {Set<string>} Set of environment variable names found
 */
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

/**
 * Parse a .env-style file and return the set of variable names defined in it.
 * @param {string} filePath - Path to the env file
 * @returns {Set<string>} Set of variable names
 */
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

async function run() {
  const envFile = process.env.INPUT_ENV_FILE || ".env.example";
  const scanDirs = (
    process.env.INPUT_SCAN_DIRS || "src,lib,app,pages,api,server,scripts"
  )
    .split(",")
    .map((d) => d.trim());
  const extensions = (
    process.env.INPUT_EXTENSIONS || "js,ts,jsx,tsx,py,rb,go,rs"
  )
    .split(",")
    .map((e) => e.trim());
  const ignorePatterns = (
    process.env.INPUT_IGNORE_PATTERNS ||
    "NODE_ENV,HOME,PATH,USER,SHELL,TERM,PWD,LANG"
  )
    .split(",")
    .map((p) => new RegExp(`^${p.trim()}$`));
  const failOnMissing =
    (process.env.INPUT_FAIL_ON_MISSING || "true") === "true";

  const documented = parseEnvFile(envFile);
  console.log(
    `Found ${documented.size} documented env vars in ${envFile}`
  );

  const usedVars = new Set();
  const varLocations = {};

  for (const dir of scanDirs) {
    const files = findFiles(dir, extensions);
    for (const file of files) {
      try {
        const content = fs.readFileSync(file, "utf8");
        const vars = extractEnvVars(content);
        for (const v of vars) {
          usedVars.add(v);
          if (!varLocations[v]) varLocations[v] = [];
          varLocations[v].push(file);
        }
      } catch (err) {
        console.warn(`Warning: could not read ${file}: ${err.message}`);
      }
    }
  }

  if (usedVars.size === 0) {
    console.log("No environment variables found in scanned files");

    if (scanDirs.every((d) => !fs.existsSync(d))) {
      const rootFiles = findFiles(".", extensions);
      for (const file of rootFiles) {
        try {
          const content = fs.readFileSync(file, "utf8");
          const vars = extractEnvVars(content);
          for (const v of vars) {
            usedVars.add(v);
            if (!varLocations[v]) varLocations[v] = [];
            varLocations[v].push(file);
          }
        } catch (err) {
          console.warn(`Warning: could not read ${file}: ${err.message}`);
        }
      }
    }
  }

  console.log(`Found ${usedVars.size} env vars used in code`);

  const missing = [];
  for (const v of usedVars) {
    if (documented.has(v)) continue;
    if (ignorePatterns.some((p) => p.test(v))) continue;
    missing.push(v);
  }

  if (missing.length === 0) {
    console.log("All environment variables are documented!");
  } else {
    console.log(`\nMissing from ${envFile}:`);
    for (const v of missing.sort()) {
      const locations = varLocations[v] || [];
      console.log(`  ${v}`);
      for (const loc of locations.slice(0, 3)) {
        console.log(`    └─ ${loc}`);
      }
      if (locations.length > 3) {
        console.log(`    └─ ... and ${locations.length - 3} more`);
      }
    }
  }

  // Write outputs using GITHUB_OUTPUT (the modern approach) with
  // a fallback to the deprecated ::set-output for older runners
  const outputFile = process.env.GITHUB_OUTPUT;
  if (outputFile) {
    fs.appendFileSync(
      outputFile,
      `missing=${JSON.stringify(missing)}\n`
    );
    fs.appendFileSync(
      outputFile,
      `documented=${JSON.stringify(Array.from(documented))}\n`
    );
  } else {
    console.log(
      `::set-output name=missing::${JSON.stringify(missing)}`
    );
    console.log(
      `::set-output name=documented::${JSON.stringify(Array.from(documented))}`
    );
  }

  if (missing.length > 0 && failOnMissing) {
    console.log(
      `\n::error::${missing.length} undocumented environment variable(s) found. Add them to ${envFile}.`
    );
    process.exit(1);
  }
}

// Export functions for testing
module.exports = { PATTERNS, findFiles, extractEnvVars, parseEnvFile };

// Run when executed directly (not when required as a module)
if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
