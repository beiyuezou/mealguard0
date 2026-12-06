import { Link } from "@tanstack/react-router";
import { BrandMark } from "./checkup";

const NAV = [
  { to: "/", label: "总览" },
  { to: "/canteen", label: "食堂档案" },
  { to: "/board/parent", label: "家长看板" },
  { to: "/board/regulator", label: "监管看板" },
  { to: "/chat", label: "AI 对话" },
  { to: "/data", label: "数据管理" },
  { to: "/settings", label: "设置" },
] as const;

export function AppHeader() {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <BrandMark className="size-7" />
          <span className="text-base font-semibold tracking-tight">食堂体检官</span>
        </Link>
        <nav className="-mx-1 flex min-w-0 gap-1 overflow-x-auto text-sm">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="shrink-0 rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              activeProps={{ className: "bg-accent text-accent-foreground font-medium" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
