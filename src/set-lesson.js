import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { config, ensureRuntimeDirs, requireAdminUrl } from "./config.js";

ensureRuntimeDirs();
requireAdminUrl();

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const logPath = path.join(config.logsDir, `set-lesson-${timestamp}.json`);

const context = await chromium.launchPersistentContext(config.userDataDir, {
  headless: false,
  viewport: { width: 1440, height: 1000 }
});

const page = context.pages()[0] || await context.newPage();
await page.goto(config.adminUrl, { waitUntil: "domcontentloaded" });

console.log("");
console.log("브라우저에서 로그인/문자인증 후, 골프 타석 시간 화면으로 이동하세요.");
console.log("대상 화면이 준비되면 이 터미널에서 Enter를 누르세요.");
console.log("");

await new Promise((resolve) => process.stdin.once("data", resolve));

const selectors = config.app.selectors;
const result = {
  url: page.url(),
  editButton: selectors.singleEditButton,
  statusSelect: selectors.drawerStatusSelect,
  saveButton: selectors.drawerSaveButton || "",
  selected: "레슨",
  saved: false
};

try {
  await page.locator(selectors.singleEditButton).click({ timeout: 10000 });
  await page.locator(selectors.drawerStatusSelect).waitFor({ timeout: 10000 });
  await page.locator(selectors.drawerStatusSelect).selectOption("002");

  if (selectors.drawerSaveButton) {
    await page.locator(selectors.drawerSaveButton).click({ timeout: 10000 });
    result.saved = true;
  } else {
    console.log("레슨 선택까지 완료했습니다. drawerSaveButton이 비어 있어 저장 버튼은 누르지 않았습니다.");
  }

  result.status = "ok";
} catch (error) {
  result.status = "failed";
  result.error = error.message;
  result.screenshotPath = path.join(config.screenshotsDir, `set-lesson-failure-${timestamp}.png`);
  await page.screenshot({ path: result.screenshotPath, fullPage: true }).catch(() => {});
  throw error;
} finally {
  fs.writeFileSync(logPath, JSON.stringify(result, null, 2));
  await context.storageState({ path: config.authStatePath });
  await context.close();
  console.log(`로그 저장 완료: ${logPath}`);
}
