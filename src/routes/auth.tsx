import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "审阅员登录 · MealSafe" },
      { name: "description", content: "审阅员登录后可导入数据、审阅数据集、复核风险线索和处理纠错申诉。" },
      { property: "og:title", content: "审阅员登录 · MealSafe" },
      { property: "og:description", content: "审阅员登录" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useLanguage();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(t("邮箱或密码不正确，或邮箱尚未确认", "Wrong email or password, or the email is not confirmed yet"));
        void navigate({ to: "/review" });
      } else {
        const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw new Error(error.message.includes("registered") ? t("该邮箱已注册", "This email is already registered") : t("注册失败，请检查邮箱和密码（至少 6 位）", "Sign-up failed: check your email and password (at least 6 characters)"));
        toast.success(t("注册成功，请到邮箱点击确认链接后再登录", "Signed up. Click the confirmation link in your email, then sign in"));
        setMode("in");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("操作失败", "Something went wrong"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto max-w-sm px-4 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">{mode === "in" ? t("审阅员登录", "Reviewer sign-in") : t("注册审阅员账号", "Create a reviewer account")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("普通访客无需登录即可浏览。导入数据、审阅、复核和处理申诉需要审阅员账号；审阅员权限由已有管理员在「审阅」页授予。", "Visitors can browse without signing in. Importing, reviewing and handling corrections need a reviewer account; an existing admin grants reviewer access on the Review page.")}</p>
      <form onSubmit={(e) => void submit(e)} className="mt-6 space-y-3">
        <label className="block space-y-1 text-sm"><span>{t("邮箱", "Email")}</span><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label className="block space-y-1 text-sm"><span>{t("密码", "Password")}</span><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "in" ? "current-password" : "new-password"} /></label>
        <Button type="submit" className="w-full" disabled={busy}>{mode === "in" ? t("登录", "Sign in") : t("注册", "Sign up")}</Button>
      </form>
      <button className="mt-4 text-sm text-primary underline" onClick={() => setMode(mode === "in" ? "up" : "in")}>{mode === "in" ? t("没有账号？注册", "No account? Sign up") : t("已有账号？登录", "Have an account? Sign in")}</button>
    </main>
  );
}
