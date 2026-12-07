const { todayDhaka } = require("./time");

function monthRange(input) {
  const month = input || todayDhaka().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const to = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); // porer mash-er 1 tarikh
  return { month, from: `${month}-01`, to };
}

module.exports = { monthRange };
