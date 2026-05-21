import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { config, ensureRuntimeDirs } from "./config.js";

ensureRuntimeDirs();

const endpoint = process.env.CDP_ENDPOINT || "http://127.0.0.1:9222";
const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
const outputPath = path.join(config.logsDir, `existing-browser-inspect-${timestamp}.json`);

const browser = await chromium.connectOverCDP(endpoint);
const contexts = browser.contexts();
const pages = contexts.flatMap((context) => context.pages());

if (pages.length === 0) {
  throw new Error("연결된 브라우저에서 열린 탭을 찾지 못했습니다.");
}

const page = pages.at(-1);

console.log("");
console.log(`연결됨: ${endpoint}`);
console.log(`현재 읽을 탭: ${page.url()}`);
console.log("원하는 화면이 이 탭에 열려 있으면 Enter를 누르세요.");
console.log("다른 탭/화면으로 이동해야 하면 먼저 브라우저에서 이동한 뒤 Enter를 누르세요.");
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
console.log(`저장 완료: ${outputPath}`);

await browser.close();
