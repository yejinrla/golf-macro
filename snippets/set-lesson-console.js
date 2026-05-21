(() => {
  const editButtonSelector = '#right-facilities-golf-time .card.golf-time[seq="18"] .btn-golf-time-upd';
  const statusSelector = "select#status";
  const saveButtonSelector = "button#btnSave";

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const waitFor = async (selector, timeout = 10000) => {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      const element = document.querySelector(selector);
      if (element) return element;
      await sleep(100);
    }
    throw new Error(`요소를 찾지 못했습니다: ${selector}`);
  };

  const fireChange = (element) => {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  };

  (async () => {
    const editButton = await waitFor(editButtonSelector);
    editButton.click();

    const status = await waitFor(statusSelector);
    status.value = "002";
    fireChange(status);

    await sleep(300);

    const saveButton = await waitFor(saveButtonSelector);
    saveButton.click();

    console.log("완료: 수정 버튼 클릭, 상태=레슨, 저장 버튼 클릭");
  })().catch((error) => {
    console.error("실패:", error);
    alert(`실패: ${error.message}`);
  });
})();
