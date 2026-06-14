const DEFAULT_SETTINGS = {
  enabled: true,
  targetPageUrl: "https://fmweb.homeknockzone.co.kr/",
  runHour: 14,
  runMinute: 25,
  sessionRefreshMinutes: 150,
  targetSeq: "5",
  editButtonSelector: '#right-facilities-golf-time .card.golf-time[seq="5"] .btn-golf-time-upd',
  editButtonRootSelector: "#right-facilities-golf-time .golf-time-list",
  editButtonText: "수정",
  editButtonIndex: 5,
  statusSelector: "select#status",
  saveButtonSelector: "button#btnSave",
  statusValue: "003",
  normalStatusValue: "001",
  inspectionStatusValue: "003"
};

if (typeof module !== "undefined") {
  module.exports = { DEFAULT_SETTINGS };
}
