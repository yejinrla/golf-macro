import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadEnvFile() {
  const envPath = path.join(rootDir, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;

    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile();

const appConfigPath = path.join(rootDir, "config.json");
const exampleConfigPath = path.join(rootDir, "config.example.json");
const baseConfig = readJson(exampleConfigPath, {});
const appConfig = readJson(appConfigPath, baseConfig);

const holidaysPath = path.join(rootDir, "holidays.json");
const holidayExamplesPath = path.join(rootDir, "holidays.example.json");
const holidays = new Set(readJson(holidaysPath, readJson(holidayExamplesPath, [])));

export const config = {
  rootDir,
  adminUrl: process.env.ADMIN_URL,
  authStatePath: path.resolve(rootDir, process.env.AUTH_STATE_PATH || ".auth/storage-state.json"),
  userDataDir: path.resolve(rootDir, process.env.USER_DATA_DIR || ".auth/browser-profile"),
  headless: String(process.env.HEADLESS || "false").toLowerCase() === "true",
  dryRun: String(process.env.DRY_RUN || "false").toLowerCase() === "true",
  logsDir: path.resolve(rootDir, "logs"),
  screenshotsDir: path.resolve(rootDir, "screenshots"),
  app: appConfig,
  holidays
};

export function ensureRuntimeDirs() {
  fs.mkdirSync(path.dirname(config.authStatePath), { recursive: true });
  fs.mkdirSync(config.userDataDir, { recursive: true });
  fs.mkdirSync(config.logsDir, { recursive: true });
  fs.mkdirSync(config.screenshotsDir, { recursive: true });
}

export function requireAdminUrl() {
  if (!config.adminUrl || config.adminUrl.includes("example.com")) {
    throw new Error("ADMIN_URL을 .env에 실제 관리자 웹 주소로 설정해 주세요.");
  }
}
