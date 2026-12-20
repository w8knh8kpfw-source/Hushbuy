import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const name = String(body.customer_name || "").trim().slice(0, 100);
    const phone = String(body.phone || "").trim().slice(0, 40);
    const address = String(body.address || "").trim().slice(0, 300);
    const comment = String(body.comment || "").trim().slice(0, 1000);
    const promoCode = String(body.promo_code || "").trim().toUpperCase();
    const promoDeadline = new Date("2027-01-02T00:00:00+05:00");
    const promoActive = promoCode === "NEWYEAR15" && new Date() < promoDeadline;
    if (promoCode && !promoActive) return json({ error: "Промокод недействителен или срок акции завершён." }, 400);
    const items = Array.isArray(body.items) ? body.items.slice(0, 40) : [];
    if (!name || !phone || !items.length) return json({ error: "Заполните имя, телефон и добавьте товары." }, 400);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const ids = items.map((item: any) => item.product_id).filter((id: string) => /^[0-9a-f-]{36}$/i.test(id));
    const { data: products } = ids.length
      ? await supabase.from("products").select("id,name,price,is_available").in("id", ids)
      : { data: [] as any[] };
    const byId = new Map((products || []).map((p: any) => [p.id, p]));
    const normalized = items.map((item: any) => {
      const qty = Math.max(1, Math.min(50, Number(item.quantity) || 1));
      const product = byId.get(item.product_id);
      if (product) {
        if (!product.is_available) throw new Error("Один из товаров закончился. Обновите корзину.");
        return { product_id: product.id, name: product.name, price: Number(product.price), quantity: qty };
      }
      // Demo catalog items are not stored in the database. Accept only bounded client values.
      if (!String(item.product_id || "").startsWith("demo-")) throw new Error("Не удалось проверить один из товаров.");
      return { product_id: String(item.product_id), name: String(item.name || "Товар").slice(0,120), price: Math.max(0, Number(item.price)||0), quantity: qty };
    });
    const subtotal = normalized.reduce((sum: number, item: any) => sum + item.price * item.quantity, 0);
    const discount = promoActive ? Math.round(subtotal * 0.15) : 0;
    const total = subtotal - discount;
    if (!Number.isFinite(total) || total <= 0) return json({ error: "Некорректная сумма заказа." }, 400);
    const orderComment = [comment, promoActive ? `Промокод NEWYEAR15: скидка 15% (−${discount} сомони)` : ""].filter(Boolean).join("\\n").slice(0, 1200);

    const { data: order, error } = await supabase.from("orders").insert({
      customer_name: name, phone, address, comment: orderComment, items: normalized, total
    }).select("id,created_at").single();
    if (error) throw error;

    const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
    const admins = (Deno.env.get("TELEGRAM_ADMIN_IDS") || "").split(",").map(x => x.trim()).filter(Boolean);
    if (token && admins.length) {
      const lines = normalized.map((i: any) => "• " + i.name + " × " + i.quantity + " — " + (i.price * i.quantity).toLocaleString("ru-RU") + " сомони").join("\n");
      const message = "НОВЫЙ ЗАКАЗ Хушбӯй\\n\\n" + lines + "\\n\\nСумма: " + subtotal.toLocaleString("ru-RU") + " сомони" + (promoActive ? "\\nПромокод NEWYEAR15: −" + discount.toLocaleString("ru-RU") + " сомони" : "") + "\\nК оплате: " + total.toLocaleString("ru-RU") + " сомони\\n\\nИмя: " + name + "\\nТелефон: " + phone + "\\nАдрес: " + (address || "не указан") + "\\nКомментарий: " + (comment || "нет") + "\\n\\nЗаказ: " + order.id;
      await Promise.all(admins.map(chat_id => fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id, text: message })
      })));
    }
    return json({ ok: true, order_id: order.id });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Не удалось создать заказ." }, 400);
  }
});