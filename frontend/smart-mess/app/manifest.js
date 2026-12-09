export default function manifest() {
  return {
    name: "Smart Mess & Hostel",
    short_name: "Smart Mess",
    description:
      "Manage mess meals, monthly accounts, payments, and hostel operations.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f1f5f9",
    theme_color: "#0f766e",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
