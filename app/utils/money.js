// 2500.00 -> "2,500" (prices come from the server as decimal strings)
export const money = (v) => String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
