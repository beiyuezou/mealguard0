// MealSafe：Relate 内存图库（只读展示）。页面发送 {id, statements|statement, params}，收到 {id, envelope}。
const engine = (f) => new URL(`/relate/${f}`, self.location.origin).href;
let db = null;
const ready = (async () => {
  const relate = await import(/* @vite-ignore */ engine("relate.js"));
  await relate.default();
  return relate;
})();
self.onmessage = async (event) => {
  const { id, op, statements, statement, params } = event.data;
  try {
    const relate = await ready;
    if (op === "load") {
      db = new relate.RelateDb(); // :memory: 每次载入一张新图
      for (const s of statements) {
        const env = JSON.parse(db.execute(s.cypher, JSON.stringify(s.params)));
        if (env.error) throw new Error(typeof env.error === "string" ? env.error : JSON.stringify(env.error));
      }
      self.postMessage({ id, envelope: { ok: true } });
      return;
    }
    if (!db) throw new Error("graph not loaded");
    const envelope = JSON.parse(db.execute(statement, params ? JSON.stringify(params) : null));
    self.postMessage({ id, envelope });
  } catch (e) {
    self.postMessage({ id, envelope: { error: String(e && e.message ? e.message : e) } });
  }
};
