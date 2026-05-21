import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { config, ensureRuntimeDirs, requireAdminUrl } from "./config.js";

ensureRuntimeDirs();
requireAdminUrl();

const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outputPath = path.join(config.logsDir, `page-inspect-${timestamp}.json`);

const context = await chromium.launchPersistentContext(config.userDataDir, {
  headless: false,
  viewport: { width: 1440, height: 1000 }
});

const page = context.pages()[0] || await context.newPage();
await page.goto(config.adminUrl, { waitUntil: "domcontentloaded" });

console.log("");
console.log("원하는 관리자 화면으로 이동한 뒤, 이 터미널에서 Enter를 누르세요.");
console.log("현재 화면의 입력칸/버튼/셀렉트/표 후보를 logs/ 아래에 저장합니다.");
console.log("");

await new Promise((resolve) => process.stdin.once("data", resolve));

const snapshot = await page.evaluate(() => {
  const visible = (element) => {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
  };

  const text = (element) => (element.innerText || element.textContent || "").trim().replace(/\s+/g, " ");

  const describe = (element) => ({
    tag: element.tagName.toLowerCase(),
    id: element.id || "",
    name: element.getAttribute("name") || "",
    type: element.getAttribute("type") || "",
    role: element.getAttribute("role") || "",
    ariaLabel: element.getAttribute("aria-label") || "",
    placeholder: element.getAttribute("placeholder") || "",
    title: element.getAttribute("title") || "",
    value: element.value || "",
    text: text(element).slice(0, 120),
    selectorHints: [
      element.id ? `#${CSS.escape(element.id)}` : "",
      element.getAttribute("name") ? `${element.tagName.toLowerCase()}[name="${element.getAttribute("name")}"]` : "",
      element.getAttribute("placeholder") ? `${element.tagName.toLowerCase()}[placeholder="${element.getAttribute("placeholder")}"]` : "",
      text(element) ? `${element.tagName.toLowerCase()}:has-text("${text(element).slice(0, 40)}")` : ""
    ].filter(Boolean)
  });

  const controls = Array.from(document.querySelectorAll("input, textarea, select, button, [role='button'], a"))
    .filter(visible)
    .map(describe);

  const tables = Array.from(document.querySelectorAll("table")).filter(visible).map((table, index) => {
    const headers = Array.from(table.querySelectorAll("th")).map(text).filter(Boolean);
    const rows = Array.from(table.querySelectorAll("tr")).slice(0, 5).map((row) =>
      Array.from(row.querySelectorAll("th, td")).map(text)
    );
    return {
      index,
      selectorHints: [`table:nth-of-type(${index + 1})`],
      headers,
      sampleRows: rows
    };
  });

  return {
    url: window.location.href,
    title: document.title,
    controls,
    tables,
    bodyTextSample: text(document.body).slice(0, 2000)
  };
});

fs.writeFileSync(outputPath, JSON.stringify(snapshot, null, 2));
await page.context().storageState({ path: config.authStatePath });

console.log(`저장 완료: ${outputPath}`);
await context.close();
