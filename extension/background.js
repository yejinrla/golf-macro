importScripts("defaults.js");

const ALARM_NAME = "daily-golf-seat-macro";
const SESSION_REFRESH_ALARM_NAME = "homeknock-session-refresh";
const MIN_SESSION_REFRESH_MINUTES = 5;
const MAX_SESSION_REFRESH_MINUTES = 1440;
const HOMEKNOCK_ORIGIN = "https://fmweb.homeknockzone.co.kr";
const SCHEDULE_PRESET_VERSION = "2026-05-25-1425-home";
let macroRunning = false;

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get({
    ...DEFAULT_SETTINGS,
    schedulePresetVersion: ""
  });
  const shouldApplySchedulePreset = existing.schedulePresetVersion !== SCHEDULE_PRESET_VERSION;
  const targetPageUrl = normalizeTargetPageUrl(existing.targetPageUrl);

  await chrome.storage.sync.set({
    ...DEFAULT_SETTINGS,
    ...existing,
    targetPageUrl,
    ...(shouldApplySchedulePreset
      ? {
          enabled: true,
          runHour: 14,
          runMinute: 25,
          schedulePresetVersion: SCHEDULE_PRESET_VERSION
        }
      : {})
  });
  await scheduleNextRun();
  await ensureSessionRefreshAlarm();
});

chrome.runtime.onStartup.addListener(async () => {
  await scheduleNextRun();
  await ensureSessionRefreshAlarm();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && (changes.enabled || changes.runHour || changes.runMinute)) {
    scheduleNextRun();
  }
  if (areaName === "sync" && changes.sessionRefreshMinutes) {
    ensureSessionRefreshAlarm();
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SESSION_REFRESH_ALARM_NAME) {
    await refreshHomeknockSession();
    return;
  }

  if (alarm.name !== ALARM_NAME) return;

  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  try {
    if (settings.enabled) {
      await runWithMacroLock(() => openAndRun(settings));
    }
  } finally {
    await scheduleNextRun();
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "NOTIFY") return false;

  chrome.notifications.create({
    type: "basic",
    iconUrl: "icon.png",
    title: message.title || "Golf Seat Macro",
    message: message.message || "완료"
  }).catch(() => {});

  return false;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "RUN_NOW") {
    chrome.storage.sync.get(DEFAULT_SETTINGS)
      .then((settings) => runWithMacroLock(() => openAndRun(settings)))
      .then(
        () => sendResponse({ ok: true }),
        (error) => sendResponse({ ok: false, error: error.message })
      );
    return true;
  }

  if (message?.type === "RUN_IN_CURRENT_TAB") {
    runWithMacroLock(runInCurrentTab).then(
      () => sendResponse({ ok: true }),
      (error) => sendResponse({ ok: false, error: error.message })
    );
    return true;
  }

  return false;
});

async function scheduleNextRun() {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  await chrome.alarms.clear(ALARM_NAME);
  if (!settings.enabled) return;

  const next = getNextRun(settings.runHour, settings.runMinute);
  await chrome.alarms.create(ALARM_NAME, { when: next.getTime() });
}

async function ensureSessionRefreshAlarm() {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const refreshMinutes = normalizeSessionRefreshMinutes(settings.sessionRefreshMinutes);
  const existing = await chrome.alarms.get(SESSION_REFRESH_ALARM_NAME);
  if (existing?.periodInMinutes === refreshMinutes) return;
  if (existing) {
    await chrome.alarms.clear(SESSION_REFRESH_ALARM_NAME);
  }

  await chrome.alarms.create(SESSION_REFRESH_ALARM_NAME, {
    delayInMinutes: refreshMinutes,
    periodInMinutes: refreshMinutes
  });
}

function normalizeSessionRefreshMinutes(value) {
  const minutes = Math.round(Number(value));
  if (!Number.isFinite(minutes)) return DEFAULT_SETTINGS.sessionRefreshMinutes;
  return Math.min(MAX_SESSION_REFRESH_MINUTES, Math.max(MIN_SESSION_REFRESH_MINUTES, minutes));
}

async function refreshHomeknockSession() {
  if (macroRunning) return;

  const tabs = await chrome.tabs.query({ url: `${HOMEKNOCK_ORIGIN}/*` });
  const candidates = tabs.filter((tab) => tab.id && !isLoginUrl(tab.url));
  const tab = candidates.find((candidate) => !candidate.active) || candidates[0];
  if (!tab?.id) return;

  await chrome.tabs.reload(tab.id).catch(() => {});
}

async function runWithMacroLock(callback) {
  if (macroRunning) {
    throw new Error("매크로가 이미 실행 중입니다.");
  }

  macroRunning = true;
  try {
    return await callback();
  } finally {
    macroRunning = false;
  }
}

function getNextRun(hour, minute) {
  const now = new Date();
  const next = new Date();
  next.setHours(Number(hour), Number(minute), 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

async function openAndRun(settings) {
  const tab = await findReusableHomeknockTab() || await chrome.tabs.create({
    url: normalizeTargetPageUrl(settings.targetPageUrl),
    active: true
  });
  await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
  await waitForTabLoaded(tab.id);
  await sendRunMessage(tab.id);
}

async function findReusableHomeknockTab() {
  const tabs = await chrome.tabs.query({ url: `${HOMEKNOCK_ORIGIN}/*` });
  return tabs.find((tab) => tab.id && !isLoginUrl(tab.url)) || null;
}

function normalizeTargetPageUrl(url) {
  try {
    const parsed = new URL(url || DEFAULT_SETTINGS.targetPageUrl);
    if (parsed.origin !== HOMEKNOCK_ORIGIN || isLoginUrl(parsed.href)) {
      return `${HOMEKNOCK_ORIGIN}/`;
    }
    return parsed.href;
  } catch {
    return `${HOMEKNOCK_ORIGIN}/`;
  }
}

function isLoginUrl(url) {
  try {
    return new URL(url).pathname.toLowerCase().includes("/login");
  } catch {
    return false;
  }
}

async function runInCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("현재 탭을 찾지 못했습니다.");
  await sendRunMessage(tab.id);
}

async function sendRunMessage(tabId) {
  const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => []);
  const frameIds = frames?.length ? frames.map((frame) => frame.frameId) : [0];
  const errors = [];

  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["content.js"]
    });
  } catch {
    // The content script may already be injected, or a frame may reject injection.
  }

  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const normalStatusValue = settings.normalStatusValue || "001";
  const inspectionStatusValue = settings.inspectionStatusValue || "003";
  let holidayTitles = [];
  let isHoliday = false;

  if (!isSunday()) {
    const holidayNavResult = await retryInFramesUntilOk(tabId, "NAVIGATE_TO_HOLIDAY_PAGE", 10000);
    if (!holidayNavResult.ok) {
      throw await failInTab(tabId, holidayNavResult.errors.join(" / ") || "휴무일 화면으로 이동하지 못했습니다.");
    }

    const holidayResult = await retryInFramesUntilOk(tabId, "CHECK_TODAY_HOLIDAY", 10000);
    if (!holidayResult.ok) {
      throw await failInTab(tabId, holidayResult.errors.join(" / ") || "오늘 휴무일 여부를 확인하지 못했습니다.");
    }

    holidayTitles = holidayResult.result?.eventTitles || [];
    isHoliday = Boolean(holidayResult.result?.isHoliday);
  }

  const navResult = await retryInFramesUntilOk(tabId, "NAVIGATE_TO_GOLF_TIME", 12000);
  if (!navResult.ok) {
    throw await failInTab(tabId, navResult.errors.join(" / ") || "골프 시간정보 화면으로 이동하지 못했습니다.");
  }

  const rules = [
    {
      seq: "18",
      statusValue: isFridayOrWeekend() || isHoliday ? normalStatusValue : inspectionStatusValue
    },
    {
      seq: "5",
      statusValue: isSunday() || isHoliday ? normalStatusValue : inspectionStatusValue
    }
  ];

  const seatsResult = await retryInFramesUntilOk(tabId, "GET_GOLF_SEATS", 5000);
  if (!seatsResult.ok || !seatsResult.result?.seats?.length) {
    throw await failInTab(tabId, seatsResult.errors.join(" / ") || "골프 타석 목록을 찾지 못했습니다.");
  }

  const seats = seatsResult.result.seats;
  const changedLabels = [];
  for (const seat of seats) {
    const seatResult = await retryInFramesUntilOk(tabId, "SELECT_GOLF_SEAT", 8000, {
      payload: { seatcd: seat.seatcd }
    });
    if (!seatResult.ok) {
      throw await failInTab(tabId, seatResult.errors.join(" / ") || `${seat.label} 타석을 선택하지 못했습니다.`);
    }

    for (const rule of rules) {
      await updateGolfTimeSeq(tabId, rule.seq, rule.statusValue);
      changedLabels.push(`${seat.label} ${rule.seq}회차=${rule.statusValue === normalStatusValue ? "정상" : "점검"}`);
    }
  }

  const holidayText = holidayTitles.length ? ` 휴무일: ${holidayTitles.join(", ")}` : "";
  await notifyDone(`골프 타석 매크로 완료: ${changedLabels.length}건 저장했습니다.${holidayText}`);
}

async function updateGolfTimeSeq(tabId, targetSeq, statusValue) {
  const clickResult = await retryInFramesUntilOk(tabId, "CLICK_GOLF_EDIT", 8000, {
    payload: { targetSeq }
  });
  if (!clickResult.ok) {
    throw await failInTab(tabId, clickResult.errors.join(" / ") || `${targetSeq}회차 수정 버튼을 찾지 못했습니다.`);
  }

  const statusResult = await retryInFramesUntilOk(tabId, "SET_GOLF_STATUS_AND_SAVE", 8000, {
    payload: { statusValue }
  });
  if (!statusResult.ok) {
    throw await failInTab(tabId, statusResult.errors.join(" / ") || `${targetSeq}회차 상태 select 또는 저장 버튼을 찾지 못했습니다.`);
  }

  await retryInFramesUntilOk(tabId, "CLICK_CONFIRM_IF_PRESENT", 3000, { requireOk: false, optionalWaitMs: 1200 });
  await clickSavedModalClose(tabId, 8000);
}

async function failInTab(tabId, message) {
  await alertInTab(tabId, `골프 타석 매크로 실패: ${message}`);
  return new Error(message);
}

async function alertInTab(tabId, message) {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (text) => alert(text),
    args: [message]
  }).catch(() => {});
}

async function notifyDone(message) {
  await chrome.notifications.create({
    type: "basic",
    iconUrl: "icon.png",
    title: "Golf Seat Macro",
    message
  }).catch(() => {});
}

async function sendToFramesUntilOk(tabId, frameIds, type, options = {}) {
  return new Promise((resolve) => {
    const results = [];
    let settled = false;

    for (const frameId of frameIds) {
      chrome.tabs.sendMessage(tabId, { type, ...(options.payload || {}) }, { frameId }).then((response) => {
        if (settled) return;
        const result = { frameId, response };
        results.push(result);

        if (response?.ok) {
          settled = true;
          resolve({ ok: true, frameId, result: response.result, errors: [] });
          return;
        }

        maybeResolveFailure();
      }).catch((error) => {
        if (settled) return;
        results.push({ frameId, error });
        maybeResolveFailure();
      });
    }

    if (options.requireOk === false) {
      setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, errors: [] });
        }
      }, options.optionalWaitMs ?? 500);
    }

    function maybeResolveFailure() {
      if (settled || results.length < frameIds.length) return;
      settled = true;
      resolve({
        ok: false,
        errors: results.map((result) => {
          if (result.response?.error) return `frame ${result.frameId}: ${result.response.error}`;
          if (result.error) return `frame ${result.frameId}: ${result.error.message}`;
          return `frame ${result.frameId}: 응답 없음`;
        })
      });
    }
  });
}

async function retryInFramesUntilOk(tabId, type, timeout, options = {}) {
  const started = Date.now();
  let lastResult = { ok: false, errors: [] };

  while (Date.now() - started < timeout) {
    const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => []);
    const frameIds = frames?.length ? frames.map((frame) => frame.frameId) : [0];
    lastResult = await sendToFramesUntilOk(tabId, frameIds, type, options);
    if (lastResult.ok) return lastResult;
    await sleep(150);
  }

  return lastResult;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function clickSavedModalClose(tabId, timeout) {
  const started = Date.now();

  while (Date.now() - started < timeout) {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        const modals = Array.from(document.querySelectorAll(".modal-content"));
        const savedModal = modals.find((modal) => (modal.innerText || "").includes("저장되었습니다."));
        if (!savedModal) return false;

        const closeButton =
          savedModal.querySelector(".modal-footer button[data-bs-dismiss='modal']") ||
          Array.from(savedModal.querySelectorAll("button"))
            .find((button) => (button.innerText || "").trim() === "닫기");

        if (!closeButton) return false;

        closeButton.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
        closeButton.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
        closeButton.click();
        return true;
      }
    }).catch(() => []);

    if (results.some((result) => result.result === true)) return true;
    await sleep(150);
  }

  return false;
}

function isSunday() {
  return new Date().getDay() === 0;
}

function isFridayOrWeekend() {
  const day = new Date().getDay();
  return day === 5 || day === 6 || day === 0;
}

function waitForTabLoaded(tabId) {
  return new Promise((resolve, reject) => {
    let settled = false;

    const timeout = setTimeout(() => {
      finish(() => reject(new Error("페이지 로딩 대기 시간이 초과되었습니다.")));
    }, 30000);

    const listener = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        finish(resolve);
      }
    };

    function finish(callback) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(listener);
      callback();
    }

    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === "complete") finish(resolve);
    }).catch(() => {});
  });
}
