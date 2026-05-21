const fields = [
  "enabled",
  "targetPageUrl",
  "runHour",
  "runMinute",
  "targetSeq",
  "editButtonSelector",
  "editButtonRootSelector",
  "editButtonText",
  "editButtonIndex",
  "statusSelector",
  "statusValue",
  "normalStatusValue",
  "inspectionStatusValue",
  "saveButtonSelector"
];

const statusEl = document.querySelector("#status");

load();

document.querySelector("#save").addEventListener("click", save);

async function load() {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  for (const field of fields) {
    const input = document.querySelector(`#${field}`);
    if (input.type === "checkbox") input.checked = Boolean(settings[field]);
    else input.value = settings[field] ?? "";
  }
}

async function save() {
  const settings = {};
  for (const field of fields) {
    const input = document.querySelector(`#${field}`);
    if (input.type === "checkbox") settings[field] = input.checked;
    else if (input.type === "number") settings[field] = Number(input.value);
    else settings[field] = input.value;
  }

  await chrome.storage.sync.set(settings);
  statusEl.textContent = "저장됨";
  setTimeout(() => {
    statusEl.textContent = "";
  }, 1500);
}
