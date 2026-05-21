import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { config, ensureRuntimeDirs, requireAdminUrl } from "./config.js";
import { getTargetDates } from "./dates.js";

ensureRuntimeDirs();
requireAdminUrl();

const interactiveLogin = process.argv.includes("--interactive-login");

if (!interactiveLogin && !fs.existsSync(config.authStatePath)) {
  throw new Error("저장된 로그인 세션이 없습니다. 먼저 npm run login 을 실행해 주세요.");
}

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const logPath = path.join(config.logsDir, `run-${timestamp}.json`);
const results = [];

let browser;
let context;

if (interactiveLogin) {
  context = await chromium.launchPersistentContext(config.userDataDir, {
    headless: false,
    viewport: { width: 1440, height: 1000 }
  });
} else {
  browser = await chromium.launch({ headless: config.headless });
  context = await browser.newContext({
    storageState: config.authStatePath,
    viewport: { width: 1440, height: 1000 }
  });
}

const page = await context.newPage();

try {
  await assertLoggedIn(page);

  for (const target of getTargetDates(config)) {
    const result = await updateDate(page, target);
    results.push(result);
    console.log(`${result.date} ${result.action}: ${result.status}`);
  }
} catch (error) {
  const screenshotPath = path.join(config.screenshotsDir, `failure-${timestamp}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
  results.push({
    status: "failed",
    error: error.message,
    screenshotPath
  });
  throw error;
} finally {
  fs.writeFileSync(logPath, JSON.stringify(results, null, 2));
  await context.close();
  if (browser) await browser.close();
  console.log(`로그 저장 완료: ${logPath}`);
}

async function assertLoggedIn(page) {
  await page.goto(config.adminUrl, { waitUntil: "domcontentloaded" });

  const loginSuccess = config.app.selectors.loginSuccess;
  const loginUrlPattern = config.app.selectors.loginUrlPattern || "/login";
  if (!loginSuccess && !loginUrlPattern) return;

  try {
    await page.waitForFunction(
      ({ loginSuccessText, loginUrlPatternValue }) => {
        const bodyText = document.body?.innerText || "";
        const onLoginUrl = loginUrlPatternValue && window.location.href.includes(loginUrlPatternValue);
        const matchedText = loginSuccessText && bodyText.includes(loginSuccessText);
        const leftLoginUrl = loginUrlPatternValue && !onLoginUrl;
        return leftLoginUrl || (matchedText && !onLoginUrl);
      },
      {
        loginSuccessText: normalizeTextSelector(loginSuccess),
        loginUrlPatternValue: loginUrlPattern
      },
      {
        timeout: interactiveLogin ? 10 * 60 * 1000 : 8000
      }
    );

    await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});

    if (loginSuccess) {
      await page.locator(loginSuccess).first().waitFor({
        timeout: 3000
      }).catch(() => {});
    }

    if (page.url().includes(loginUrlPattern)) {
      throw new Error("로그인 성공 조건을 만족하지 못했습니다.");
    }

    if (interactiveLogin) {
      await page.context().storageState({ path: config.authStatePath });
    }
  } catch {
    if (interactiveLogin) {
      throw new Error("10분 안에 로그인 완료 상태를 확인하지 못했습니다. 로그인 후 URL이 /login 밖으로 이동하는지 또는 loginSuccess 셀렉터를 확인해 주세요.");
    }
    throw new Error("로그인 세션이 만료된 것 같습니다. npm run login 또는 npm run run:after-login 으로 다시 인증해 주세요.");
  }
}

function normalizeTextSelector(selector) {
  if (!selector) return "";
  if (selector.startsWith("text=")) return selector.slice(5);
  const hasTextMatch = selector.match(/:has-text\(['"](.+?)['"]\)/);
  if (hasTextMatch) return hasTextMatch[1];
  return "";
}

async function updateDate(page, target) {
  const { selectors, timeRange, targetSeatNames } = config.app;
  const scheduleUrl = selectors.schedulePageUrl || config.adminUrl;

  await page.goto(scheduleUrl, { waitUntil: "domcontentloaded" });
  await setDateAndSearch(page, selectors, target.dateKey);

  const rows = await page.locator(selectors.seatRows).all();
  let changed = 0;
  const skippedSeats = [];

  for (const row of rows) {
    const seatName = await readSeatName(row, selectors);
    if (targetSeatNames.length > 0 && !targetSeatNames.includes(seatName)) {
      skippedSeats.push(seatName);
      continue;
    }

    const slot = row.locator(selectors.timeSlot).filter({
      hasText: `${timeRange.start}`
    }).first();

    if ((await slot.count()) === 0) {
      skippedSeats.push(seatName || "(이름 없는 타석)");
      continue;
    }

    const select = slot.locator(selectors.statusSelect).first();
    if ((await select.count()) === 0) {
      skippedSeats.push(seatName || "(상태 선택 없음)");
      continue;
    }

    if (!config.dryRun) {
      await select.selectOption({ label: target.action }).catch(async () => {
        await select.selectOption(target.action);
      });
    }
    changed += 1;
  }

  if (!config.dryRun && changed > 0) {
    await page.locator(selectors.saveButton).first().click();
    if (selectors.successToast) {
      await page.locator(selectors.successToast).first().waitFor({ timeout: 10000 }).catch(() => {});
    }
  }

  return {
    date: target.dateKey,
    action: target.action,
    status: config.dryRun ? "dry-run" : "updated",
    changed,
    skippedSeats
  };
}

async function setDateAndSearch(page, selectors, dateKey) {
  if (!selectors.dateInput) return;

  const dateInput = page.locator(selectors.dateInput).first();
  await dateInput.fill(dateKey);

  if (selectors.searchButton) {
    await page.locator(selectors.searchButton).first().click();
    await page.waitForLoadState("networkidle").catch(() => {});
  }
}

async function readSeatName(row, selectors) {
  if (!selectors.seatName) return "";
  const locator = row.locator(selectors.seatName).first();
  if ((await locator.count()) === 0) return "";
  return (await locator.innerText()).trim();
}
