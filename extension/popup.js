const statusEl = document.querySelector("#status");

document.querySelector("#runCurrent").addEventListener("click", async () => {
  await send("RUN_IN_CURRENT_TAB");
});

document.querySelector("#runTarget").addEventListener("click", async () => {
  await send("RUN_NOW");
});

document.querySelector("#options").addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});

async function send(type) {
  statusEl.textContent = "실행 중...";
  const response = await chrome.runtime.sendMessage({ type });
  statusEl.textContent = response?.ok ? "실행 요청 완료" : `실패: ${response?.error || "알 수 없는 오류"}`;
}
