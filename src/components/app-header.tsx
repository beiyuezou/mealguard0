import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { BrandMark } from "./checkup";
import { supabase } from "@/integrations/supabase/client";
import { useRoles } from "@/hooks/use-roles";

const NAV = [
  { to: "/", label: "总览" },
  { to: "/canteen", label: "食堂档案" },
  { to: "/board/parent", label: "家长看板" },
  { to: "/board/regulator", label: "监管看板" },
  { to: "/chat", label: "AI 对话" },
  { to: "/data", label: "数据管理" },
  { to: "/review", label: "审阅" },
  { to: "/settings", label: "设置" },
] as const;

export function AppHeader() {
  const { signedIn, roles } = useRoles();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  };
  return (
    <header className="no-print sticky top-0 z-30 border-b border-border bg-linear-to-b from-sage/80 to-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:gap-6">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <BrandMark className="size-6" />
          <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">食堂体检官</span>
        </Link>
        <nav className="-mx-1 flex min-w-0 items-center gap-0.5 overflow-x-auto text-sm [scrollbar-width:none]">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/" }}
              className="inline-flex h-8 shrink-0 items-center rounded-md px-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              activeProps={{ className: "bg-accent text-primary font-medium hover:bg-accent hover:text-primary" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto shrink-0 text-sm">
          {signedIn ? (
            <button onClick={() => void signOut()} className="inline-flex h-8 items-center rounded-md px-3 text-muted-foreground hover:bg-muted hover:text-foreground" title={roles?.email}>
              {roles?.reviewer ? "审阅员 · " : ""}退出
            </button>
          ) : (
            <Link to="/auth" className="inline-flex h-8 items-center rounded-md px-3 text-muted-foreground hover:bg-muted hover:text-foreground">审阅员登录</Link>
          )}
        </div>
      </div>
    </header>
  );
}
