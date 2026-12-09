// ['#', 'Label'] mane sidebar-er group heading
export const NAV = {
  member: [
    ["home", "Home"],
    ["meal", "Meal on/off"],
    ["hisab", "My hisab"],
    ["payments", "Payments"],
    ["settlement", "Settlement"],
    ["disputes", "Disputes"],
    ["seat", "My seat & rent"],
    ["rent-ledger", "Rent transparency"],
    ["notifications", "Notifications"],
    ["profile", "Profile"],
  ],
  manager: [
    ["#", "Daily"],
    ["dashboard", "Dashboard"],
    ["meal-sheet", "Meal sheet"],
    ["meal", "My meals"],
    ["bazar", "Bazar entry"],
    ["expenses", "Expenses"],
    ["inventory", "Inventory"],
    ["planner", "Bazar planner"],
    ["#", "Money"],
    ["monthly-hisab", "Monthly hisab"],
    ["collect", "Collect payments"],
    ["settlement", "Settlement"],
    ["#", "People"],
    ["members", "Members"],
    ["manager-disputes", "Disputes"],
    ["#", "Reports"],
    ["analytics", "Analytics"],
    ["audit-log", "Audit log"],
    ["notifications", "Notifications"],
    ["profile", "Profile"],
  ],
  hostel_manager: [
    ["members", "Members"],
    ["rooms", "Rooms & seats"],
    ["rent", "Rent & dues"],
    ["notifications", "Notifications"],
    ["profile", "Profile"],
  ],
  admin: [
    ["admin-overview", "Super Admin"],
    ["plans", "Plans & settings"],
    ["profile", "Profile"],
  ],
};

export const ROLE_LABEL = {
  member: "Member",
  manager: "Manager",
  hostel_manager: "Hostel Management",
  admin: "Super Admin",
};

export const HOME = {
  member: "/home",
  manager: "/dashboard",
  hostel_manager: "/rooms",
  admin: "/admin-overview",
};

export function titleFor(slug) {
  if (slug === "payment-result") return "Payment status";
  for (const items of Object.values(NAV)) {
    const found = items.find(([s]) => s === slug);
    if (found) return found[1];
  }
  return null;
}
