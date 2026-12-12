import { useEffect, useRef, useState } from "react";
import type { Statement } from "@/lib/graph";

type Envelope = { rows?: Record<string, unknown>[]; error?: unknown; ok?: boolean };

/** 在浏览器的模块 worker 里运行 Relate（内存模式），载入给定语句后供只读查询 */
export function useRelate(statements: Statement[] | null) {
  const worker = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (e: Envelope) => void>());
  const next = useRef(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const send = (msg: Record<string, unknown>) =>
    new Promise<Envelope>((resolve) => {
      const id = next.current++;
      pending.current.set(id, resolve);
      worker.current?.postMessage({ id, ...msg });
    });

  useEffect(() => {
    const w = new Worker("/relate-worker.js", { type: "module" });
    worker.current = w;
    w.onmessage = (ev: MessageEvent<{ id: number; envelope: Envelope }>) => {
      const cb = pending.current.get(ev.data.id);
      pending.current.delete(ev.data.id);
      cb?.(ev.data.envelope);
    };
    return () => { w.terminate(); worker.current = null; };
  }, []);

  useEffect(() => {
    if (!statements) return;
    setState("loading");
    void send({ op: "load", statements }).then((e) => {
      if (e.error) { setError(String(e.error)); setState("error"); } else setState("ready");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statements]);

  const query = async (statement: string, params?: Record<string, unknown>) => {
    const e = await send({ op: "query", statement, params });
    if (e.error) throw new Error(typeof e.error === "string" ? e.error : JSON.stringify(e.error));
    return e.rows ?? [];
  };
  return { state, error, query };
}
