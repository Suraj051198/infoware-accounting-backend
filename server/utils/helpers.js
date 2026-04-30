function round2(value) {
  return Number(Number(value).toFixed(2));
}

function nowIso() {
  return new Date().toISOString();
}

module.exports = {
  round2,
  nowIso,
};
