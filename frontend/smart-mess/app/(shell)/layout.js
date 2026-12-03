import { Suspense } from "react";
import Shell from "./Shell";

export default function ShellLayout({ children }) {
  return (
    <Suspense fallback={<div className="p-8 text-slate-500">Loading…</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
