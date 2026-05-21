chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "NAVIGATE_TO_HOLIDAY_PAGE") {
    navigateToHolidayPage().then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "CHECK_TODAY_HOLIDAY") {
    checkTodayHoliday().then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "NAVIGATE_TO_GOLF_TIME") {
    navigateToGolfTime().then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "GET_GOLF_SEATS") {
    getGolfSeats().then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "SELECT_GOLF_SEAT") {
    selectGolfSeat(message.seatcd).then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "CLICK_GOLF_EDIT") {
    clickEditButton(message.targetSeq).then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "SET_GOLF_STATUS_AND_SAVE") {
    setStatusAndSave(message.statusValue).then(
      (result) => sendResponse({ ok: true, result }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "CLICK_CONFIRM_IF_PRESENT") {
    clickConfirmIfPresent(3000).then(
      (clicked) => sendResponse({ ok: Boolean(clicked), clicked }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type === "CLICK_SAVED_MODAL_CLOSE_IF_PRESENT") {
    clickSavedModalCloseIfPresent(3000).then(
      (clicked) => sendResponse({ ok: Boolean(clicked), clicked }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  if (message?.type !== "RUN_GOLF_SEAT_MACRO") return false;

  if (!hasGolfTimeCandidate()) {
    sendResponse({ ok: false, error: `현재 프레임에 골프 시간 카드가 없습니다. ${diagnostics()}` });
    return false;
  }

  runMacro().then(
    (result) => sendResponse({ ok: true, result }),
    (error) => {
      sendResponse({ ok: false, error: error.message });
    }
  );

  return true;
});

if (!globalThis.__homeknockGolfMacroLoaded) {
  globalThis.__homeknockGolfMacroLoaded = true;
}

async function runMacro() {
  await navigateToGolfTime();
  await clickEditButton();
  return setStatusAndSave();
}

async function navigateToHolidayPage() {
  if (document.querySelector(".fc-daygrid-day") || document.documentElement.id === "ftas001") {
    return { alreadyThere: true, url: location.href };
  }

  if (!document.querySelector("#leftNavBar")) {
    throw new Error(`좌측 메뉴를 찾지 못했습니다. ${diagnostics()}`);
  }

  await clickIfPresent("#운영설정 > a", 800);
  await sleep(100);
  await clickIfPresent("#시설시간설정 > a", 800);
  await sleep(100);

  const holidayMenu = await waitFor("#ftas001", 3000);
  holidayMenu.click();

  return { navigated: true, url: location.href };
}

async function checkTodayHoliday() {
  const todayCell = await waitForFunctionElement(() => {
    const todayDate = formatDate(new Date());
    return (
      document.querySelector(`.fc-daygrid-day[data-date="${todayDate}"]`) ||
      document.querySelector(".fc-daygrid-day.fc-day-today")
    );
  }, 8000, "오늘 날짜 셀을 찾지 못했습니다.");

  const eventTitles = Array.from(todayCell.querySelectorAll(".fc-event-title"))
    .map((element) => element.innerText.trim())
    .filter(Boolean);

  return {
    isHoliday: eventTitles.length > 0,
    eventTitles,
    url: location.href
  };
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function navigateToGolfTime() {
  if (hasGolfTimeCandidate()) {
    return { alreadyThere: true, url: location.href };
  }

  if (!document.querySelector(".left-facilities")) {
    await clickMenuPathIfPresent();
    await waitFor(".left-facilities", 8000);
  }

  await clickGolfFacility();
  await clickGolfTimeTab();
  await waitForGolfTimeCandidate();

  return { navigated: true, url: location.href };
}

async function clickMenuPathIfPresent() {
  const operationSettings = document.getElementById("운영설정");
  if (!operationSettings && !document.getElementById("faas001")) {
    throw new Error(`첫 화면 메뉴를 찾지 못했습니다. ${diagnostics()}`);
  }

  await clickIfPresent("#운영설정 > a", 800);
  await sleep(120);
  await clickIfPresent("#시설설정 > a", 800);
  await sleep(120);

  const facilityMenu = await waitFor("#faas001", 3000);
  facilityMenu.click();
}

async function clickGolfFacility() {
  const facilityCard = await waitFor('.left-facilities .card[facd="GF001"]', 8000);
  const clickable = facilityCard.querySelector(".card-body") || facilityCard;
  clickable.click();

  await waitForFunctionElement(() => {
    const selectedGolfCard = document.querySelector('.left-facilities .card.selected[facd="GF001"]');
    const facilityName = document.querySelector("#facilitiesName")?.innerText?.trim();
    const facilityCode = document.querySelector("#faCd")?.innerText?.trim();
    if (selectedGolfCard || facilityName === "골프장" || facilityCode === "GF001") {
      return selectedGolfCard || document.querySelector("#facilitiesName") || document.querySelector("#faCd");
    }
    return null;
  }, 8000, "골프장 시설 선택이 완료되지 않았습니다.");
}

async function clickGolfTimeTab() {
  const tab = await waitForVisible("#golfTimeTab", 8000);
  tab.click();
}

async function waitForGolfTimeCandidate() {
  await waitForFunctionElement(() => (
    document.querySelector('[seq="18"]') ||
    document.querySelector('[seq="5"]') ||
    document.querySelector(".card.golf-time")
  ), 12000, "골프 시간정보 카드가 로드되지 않았습니다.");
}

async function getGolfSeats() {
  const seatElements = Array.from(document.querySelectorAll(".golf-time-seat-list .golf-seat"));
  const seats = seatElements.map((element) => ({
    seatcd: element.getAttribute("seatcd") || "",
    label: element.innerText.trim().replace(/\s+/g, " ")
  })).filter((seat) => seat.seatcd);

  if (seats.length === 0) {
    throw new Error(`골프 타석 목록이 없습니다. ${diagnostics()}`);
  }

  return { seats, url: location.href };
}

async function selectGolfSeat(seatcd) {
  const seat = await waitForFunctionElement(() => (
    Array.from(document.querySelectorAll(".golf-time-seat-list .golf-seat"))
      .find((element) => element.getAttribute("seatcd") === seatcd)
  ), 5000, `${seatcd} 타석을 찾지 못했습니다.`);
  const label = seat.innerText.trim().replace(/\s+/g, " ");

  seat.click();

  await waitForFunctionElement(() => {
    const selected = Array.from(document.querySelectorAll(".golf-time-seat-list .golf-seat.selected"))
      .find((element) => element.getAttribute("seatcd") === seatcd);
    const hasTargetCards = document.querySelector('[seq="18"]') && document.querySelector('[seq="5"]');
    return selected && hasTargetCards ? selected : null;
  }, 8000, `${label || seatcd} 타석 시간정보가 로드되지 않았습니다.`);

  return { selected: seatcd, label, url: location.href };
}

async function clickEditButton(overrideTargetSeq) {
  if (!hasGolfTimeCandidate()) {
    throw new Error(`현재 프레임에 골프 시간 카드가 없습니다. ${diagnostics()}`);
  }

  const settings = await chrome.storage.sync.get({
    targetSeq: "5",
    editButtonSelector: '#right-facilities-golf-time .card.golf-time[seq="5"] .btn-golf-time-upd',
    editButtonRootSelector: "#right-facilities-golf-time .golf-time-list",
    editButtonText: "수정",
    editButtonIndex: 5,
    statusSelector: "select#status",
    saveButtonSelector: "button#btnSave",
    statusValue: "003"
  });

  if (overrideTargetSeq) {
    settings.targetSeq = overrideTargetSeq;
  }

  const editButton = await findEditButton(settings);
  editButton.click();
  return { clicked: true, targetSeq: settings.targetSeq, url: location.href };
}

async function setStatusAndSave(overrideStatusValue) {
  const settings = await chrome.storage.sync.get({
    statusSelector: "select#status",
    saveButtonSelector: "button#btnSave",
    statusValue: "003"
  });

  const status = await waitFor(settings.statusSelector, 800);
  status.value = overrideStatusValue || settings.statusValue;
  fireChange(status);

  const saveButton = await waitFor(settings.saveButtonSelector, 800);
  saveButton.click();

  notify("골프 타석 매크로 완료", "상태를 변경하고 저장까지 진행했습니다.");
  return { changedTo: overrideStatusValue || settings.statusValue, url: location.href };
}

async function clickConfirmIfPresent(timeout = 2000) {
  const confirmButton = await waitForOptional("#confirmOkBtn", timeout);
  if (!confirmButton) return false;
  confirmButton.click();
  return true;
}

async function clickSavedModalCloseIfPresent(timeout = 2000) {
  const started = Date.now();

  while (Date.now() - started < timeout) {
    const modals = Array.from(document.querySelectorAll(".modal-content"));
    const savedModal = modals.find((modal) => modal.innerText.includes("저장되었습니다."));
    if (savedModal) {
      const closeButton =
        savedModal.querySelector(".modal-footer button[data-bs-dismiss='modal']") ||
        Array.from(savedModal.querySelectorAll("button"))
          .find((button) => button.innerText.trim() === "닫기");

      if (closeButton) {
        closeButton.click();
        return true;
      }
    }
    await sleep(50);
  }

  return false;
}

async function findEditButton(settings) {
  const targetSeq = settings.targetSeq || "5";
  const candidateSelectors = [
    `#right-facilities-golf-time .card.golf-time[seq="${targetSeq}"] .btn-golf-time-upd`,
    `.card.golf-time[seq="${targetSeq}"] .btn-golf-time-upd`,
    `[seq="${targetSeq}"] .btn-golf-time-upd`,
    `.card.golf-time[seq="${targetSeq}"] button`,
    `[seq="${targetSeq}"] button`,
    settings.editButtonSelector
  ].filter(Boolean);

  for (const selector of candidateSelectors) {
    try {
      return await waitFor(selector, 1500);
    } catch {
      // Try the next selector candidate.
    }
  }

  try {
    return findButtonInsideSeq(targetSeq, settings.editButtonText || "수정");
  } catch {
    const buttons = await waitForEditButtons(settings);
    const index = Number(settings.editButtonIndex || 1) - 1;
    const button = buttons[index];
    if (!button) {
      throw new Error(`수정 버튼 ${buttons.length}개를 찾았지만 ${settings.editButtonIndex}번째 버튼은 없습니다. ${diagnostics()}`);
    }
    return button;
  }
}

function findButtonInsideSeq(seq, buttonText) {
  const card = document.querySelector(`[seq="${seq}"]`);
  if (!card) {
    throw new Error(`seq="${seq}" 카드를 찾지 못했습니다.`);
  }

  const button = Array.from(card.querySelectorAll("button, a, [role='button']"))
    .filter(isVisible)
    .find((element) => element.innerText.trim().includes(buttonText));

  if (!button) {
    throw new Error(`seq="${seq}" 카드 안에서 "${buttonText}" 버튼을 찾지 못했습니다.`);
  }

  return button;
}

async function waitForEditButtons(settings, timeout = 10000) {
  const started = Date.now();

  while (Date.now() - started < timeout) {
    const root = document.querySelector(settings.editButtonRootSelector) || document;
    const buttons = Array.from(root.querySelectorAll("button, a, [role='button']"))
      .filter(isVisible)
      .filter((element) => element.innerText.trim().includes(settings.editButtonText));

    if (buttons.length > 0) return buttons;
    await sleep(100);
  }

  throw new Error(`"${settings.editButtonText}" 버튼을 찾지 못했습니다. ${diagnostics()}`);
}

function isVisible(element) {
  const style = window.getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
}

function waitFor(selector, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const element = document.querySelector(selector);
      if (element) {
        clearInterval(timer);
        resolve(element);
        return;
      }

      if (Date.now() - started > timeout) {
        clearInterval(timer);
        reject(new Error(`요소를 찾지 못했습니다: ${selector}`));
      }
    }, 100);
  });
}

function waitForVisible(selector, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const element = document.querySelector(selector);
      if (element && isVisible(element)) {
        clearInterval(timer);
        resolve(element);
        return;
      }

      if (Date.now() - started > timeout) {
        clearInterval(timer);
        reject(new Error(`보이는 요소를 찾지 못했습니다: ${selector}`));
      }
    }, 100);
  });
}

async function clickIfPresent(selector, timeout = 1000) {
  const element = await waitForOptional(selector, timeout);
  if (element) {
    element.click();
    return true;
  }
  return false;
}

function waitForFunctionElement(fn, timeout, errorMessage) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const element = fn();
      if (element && isVisible(element)) {
        clearInterval(timer);
        resolve(element);
        return;
      }

      if (Date.now() - started > timeout) {
        clearInterval(timer);
        reject(new Error(`${errorMessage} ${diagnostics()}`));
      }
    }, 100);
  });
}

function waitForOptional(selector, timeout = 1000) {
  return new Promise((resolve) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const element = document.querySelector(selector);
      if (element && isVisible(element)) {
        clearInterval(timer);
        resolve(element);
        return;
      }

      if (Date.now() - started > timeout) {
        clearInterval(timer);
        resolve(null);
      }
    }, 50);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fireChange(element) {
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function notify(title, message) {
  chrome.runtime.sendMessage({ type: "NOTIFY", title, message }).catch(() => {});
}

function hasGolfTimeCandidate() {
  return Boolean(
    document.querySelector(".card.golf-time") ||
    document.querySelector("[seq]")
  );
}

function targetSeqCount() {
  return document.querySelectorAll('[seq="5"]').length;
}

function legacySeq18Count() {
  return document.querySelectorAll('[seq="18"]').length;
}

function diagnostics() {
  const seq5Count = targetSeqCount();
  const seq18Count = legacySeq18Count();
  const golfCardCount = document.querySelectorAll(".card.golf-time").length;
  const buttonCount = Array.from(document.querySelectorAll("button, a, [role='button']"))
    .filter(isVisible)
    .length;
  const textSample = (document.body?.innerText || "").trim().replace(/\s+/g, " ").slice(0, 120);
  return `진단: url=${location.href}, seq5=${seq5Count}, seq18=${seq18Count}, golfCards=${golfCardCount}, visibleButtons=${buttonCount}, text="${textSample}"`;
}
