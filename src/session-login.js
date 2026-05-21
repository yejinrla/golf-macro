import { chromium } from "playwright";
import { config, ensureRuntimeDirs, requireAdminUrl } from "./config.js";

ensureRuntimeDirs();
requireAdminUrl();

const context = await chromium.launchPersistentContext(config.userDataDir, {
  headless: false,
  viewport: { width: 1440, height: 1000 }
});

const page = context.pages()[0] || await context.newPage();
await page.goto(config.adminUrl, { waitUntil: "domcontentloaded" });

console.log("");
console.log("브라우저에서 직접 로그인하고 문자 인증까지 완료해 주세요.");
console.log("로그인이 끝나면 이 터미널로 돌아와 Enter를 누르면 세션을 저장합니다.");
console.log("");

await new Promise((resolve) => process.stdin.once("data", resolve));

await context.storageState({ path: config.authStatePath });
console.log(`로그인 세션 저장 완료: ${config.authStatePath}`);

await context.close();
