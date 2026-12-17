import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const token = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const admins = (Deno.env.get("TELEGRAM_ADMIN_IDS") || "").split(",").map(x => x.trim()).filter(Boolean);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const api = (method: string) => "https://api.telegram.org/bot" + token + "/" + method;
async function send(chat_id: number, text: string, reply_markup?: unknown) {
  return fetch(api("sendMessage"), { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({chat_id,text,reply_markup}) });
}
const keyboard = { keyboard: [[{text:"➕ Добавить товар"},{text:"📦 Товары"}],[{text:"🧾 Новые заказы"}]], resize_keyboard:true };
const categories = ["Парфюмерия","Макияж","Уход за лицом","Уход за волосами","Ногти","Аксессуары","Другое"];
async function saveSession(user: number, chat: number, step: string, draft: Record<string,unknown> = {}) {
  await db.from("telegram_admin_sessions").upsert({telegram_user_id:user,chat_id:chat,step,draft,updated_at:new Date().toISOString()});
}
async function getSession(user: number) {
  const {data}=await db.from("telegram_admin_sessions").select("*").eq("telegram_user_id",user).maybeSingle();
  return data;
}
async function photoUrl(fileId: string) {
  const meta=await fetch(api("getFile")+"?file_id="+encodeURIComponent(fileId)).then(r=>r.json());
  if(!meta.ok) throw new Error("Не удалось получить фото из Telegram.");
  const url="https://api.telegram.org/file/bot"+token+"/"+meta.result.file_path;
  const image=await fetch(url);
  if(!image.ok) throw new Error("Не удалось загрузить фото.");
  const bytes=new Uint8Array(await image.arrayBuffer());
  const path="products/"+crypto.randomUUID()+".jpg";
  const {error}=await db.storage.from("product-images").upload(path,bytes,{contentType:"image/jpeg",upsert:false});
  if(error) throw error;
  return db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}
Deno.serve(async(req)=>{
  if(req.method!=="POST") return new Response("ok");
  try {
    const update=await req.json();
    const msg=update.message;
    const cb=update.callback_query;
    if(cb){
      const user=String(cb.from.id),chat=cb.message.chat.id;
      await fetch(api("answerCallbackQuery"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({callback_query_id:cb.id})});
      if(!admins.includes(user)) return new Response("ok");
      if(cb.data.startsWith("cat:")){
        const session=await getSession(Number(user));
        if(session?.step==="category"){
          await saveSession(Number(user),chat,"confirm",{...session.draft,category:cb.data.slice(4)});
          const d={...session.draft,category:cb.data.slice(4)};
          await send(chat,"Проверьте товар:\n\n"+d.name+"\n"+d.description+"\nЦена: "+d.price+" сомони\nКатегория: "+d.category,{inline_keyboard:[[{text:"Опубликовать",callback_data:"publish"},{text:"Отмена",callback_data:"cancel"}]]});
        }
      } else if(cb.data==="publish"){
        const session=await getSession(Number(user));
        if(session?.step!=="confirm") return new Response("ok");
        const d=session.draft as any;
        const {error}=await db.from("products").insert({name:d.name,description:d.description,price:Number(d.price),category:d.category,image:d.image,is_available:true});
        if(error) throw error;
        await saveSession(Number(user),chat,"idle",{});
        await send(chat,"✅ Товар опубликован и появился в каталоге сайта.",keyboard);
      } else if(cb.data==="cancel"){
        await saveSession(Number(user),chat,"idle",{});
        await send(chat,"Добавление товара отменено.",keyboard);
      }
      return new Response("ok");
    }
    if(!msg) return new Response("ok");
    const user=String(msg.from.id),chat=msg.chat.id;
    if(!admins.includes(user)){await send(chat,"Доступ закрыт.");return new Response("ok");}
    const text=String(msg.text||"").trim();
    if(text==="/start"){await saveSession(Number(user),chat,"idle",{});await send(chat,"HUSHBUY · Панель управления\n\nДобавляйте товары в каталог и просматривайте заказы.",keyboard);return new Response("ok");}
    if(text==="➕ Добавить товар"){await saveSession(Number(user),chat,"photo",{});await send(chat,"Шаг 1 из 5. Отправьте фотографию товара.");return new Response("ok");}
    if(text==="📦 Товары"){
      const {data}=await db.from("products").select("id,name,price,is_available").order("created_at",{ascending:false}).limit(30);
      await send(chat,(data||[]).map((p:any)=> (p.is_available?"🟢":"⚪")+" "+p.name+" — "+p.price+" сомони").join("\n")||"Пока товаров нет.",keyboard);return new Response("ok");
    }
    if(text==="🧾 Новые заказы"){
      const {data}=await db.from("orders").select("id,customer_name,phone,total,created_at").eq("status","new").order("created_at",{ascending:false}).limit(10);
      await send(chat,(data||[]).map((o:any)=>"Заказ "+o.id+"\n"+o.customer_name+" · "+o.phone+"\n"+o.total+" сомони").join("\n\n")||"Новых заказов нет.",keyboard);return new Response("ok");
    }
    const session=await getSession(Number(user));
    if(!session) {await send(chat,"Нажмите /start, чтобы открыть меню.",keyboard);return new Response("ok");}
    const draft=session.draft||{};
    if(session.step==="photo"){
      if(!msg.photo?.length){await send(chat,"Пожалуйста, отправьте фото товара.");return new Response("ok");}
      const image=await photoUrl(msg.photo[msg.photo.length-1].file_id);
      await saveSession(Number(user),chat,"name",{image});
      await send(chat,"Фото принято. Шаг 2 из 5. Напишите название товара.");return new Response("ok");
    }
    if(session.step==="name"){
      if(!text){await send(chat,"Напишите название текстом.");return new Response("ok");}
      await saveSession(Number(user),chat,"description",{...draft,name:text.slice(0,120)});
      await send(chat,"Шаг 3 из 5. Напишите описание товара.");return new Response("ok");
    }
    if(session.step==="description"){
      await saveSession(Number(user),chat,"price",{...draft,description:text.slice(0,500)});
      await send(chat,"Шаг 4 из 5. Укажите цену в сомони (только число).");return new Response("ok");
    }
    if(session.step==="price"){
      const price=Number(text.replace(",","."));
      if(!Number.isFinite(price)||price<0){await send(chat,"Введите корректную цену, например 150.");return new Response("ok");}
      await saveSession(Number(user),chat,"category",{...draft,price});
      await send(chat,"Шаг 5 из 5. Выберите категорию.",{inline_keyboard:categories.map(c=>[{text:c,callback_data:"cat:"+c}])});return new Response("ok");
    }
    await send(chat,"Используйте кнопки меню.",keyboard);
    return new Response("ok");
  } catch(error) {
    console.error(error);
    return new Response("ok");
  }
});