const DEFAULT_SETTINGS = {
  enabled: false,
  targetPageUrl: "https://fmweb.homeknockzone.co.kr/login",
  runHour: 8,
  runMinute: 30,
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
