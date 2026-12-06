import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getMyRoles } from "@/lib/review.functions";

/** 当前登录账号与角色；未登录返回 null */
export function useRoles() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    return () => data.subscription.unsubscribe();
  }, []);
  const fn = useServerFn(getMyRoles);
  const q = useQuery({ queryKey: ["my-roles", signedIn], queryFn: () => fn(), enabled: signedIn === true });
  return { ready: signedIn !== null && (signedIn === false || !q.isLoading), signedIn: signedIn === true, roles: signedIn ? (q.data ?? null) : null };
}
