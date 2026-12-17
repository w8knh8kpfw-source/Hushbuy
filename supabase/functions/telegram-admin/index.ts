import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const token = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
const webhookSecret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") || "";
const admins = (Deno.env.get("TELEGRAM_ADMIN_IDS") || "").split(",").map(x => x.trim()).filter(Boolean);
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const api = (method: string) => "https://api.telegram.org/bot" + token + "/" + method;
async function send(chat_id: number, text: string, reply_markup?: unknown) {
  return fetch(api("sendMessage"), { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({chat_id,text,reply_markup}) });
}
const keyboard = { keyboard: [[{text:"Добавить товар"},{text:"Товары"}],[{text:"Новые заказы"}]], resize_keyboard:true };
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
  const ext=(meta.result.file_path.split(".").pop()||"jpg").toLowerCase();
  const mime=ext==="png"?"image/png":ext==="webp"?"image/webp":"image/jpeg";
  const path="products/"+crypto.randomUUID()+"."+ext;
  const {error}=await db.storage.from("product-images").upload(path,bytes,{contentType:mime,upsert:false});
  if(error) throw error;
  return db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}
async function showProducts(chat: number) {
  const {data,error}=await db.from("products").select("id,name,price,is_available,is_original").order("created_at",{ascending:false}).limit(30);
  if(error) throw error;
  if(!data?.length){await send(chat,"Пока товаров нет.",keyboard);return;}
  for(const p of data){
    await send(chat,(p.is_available?"В наличии":"Нет в наличии")+"\n"+p.name+"\n"+(p.is_original===true?"ОРИГИНАЛ":p.is_original===false?"КОПИЯ LUX":"Статус не указан")+"\nЦена: "+p.price+" сомони",{
      inline_keyboard:[[
        {text:"Изменить цену",callback_data:"pprice:"+p.id},
        {text:p.is_available?"Скрыть":"Вернуть в каталог",callback_data:"ptoggle:"+p.id}
      ],[{text:"Удалить товар",callback_data:"pdel:"+p.id}]]
    });
  }
  await send(chat,"Показаны последние "+data.length+" товаров.",keyboard);
}
async function showOrders(chat: number) {
  const {data,error}=await db.from("orders").select("id,customer_name,phone,address,items,total,created_at,status").eq("status","new").order("created_at",{ascending:false}).limit(10);
  if(error) throw error;
  if(!data?.length){await send(chat,"Новых заказов нет.",keyboard);return;}
  for(const o of data){
    const lines=(Array.isArray(o.items)?o.items:[]).map((i:any)=>"• "+i.name+" × "+i.quantity).join("\n");
    await send(chat," НОВЫЙ ЗАКАЗ\n"+o.customer_name+" · "+o.phone+"\n"+(o.address||"Адрес не указан")+"\n\n"+lines+"\n\nИтого: "+o.total+" сомони\nID: "+o.id,{
      inline_keyboard:[[{text:"Подтвердить",callback_data:"ostat:confirmed:"+o.id},{text:"Завершить",callback_data:"ostat:completed:"+o.id}],[{text:"Отменить",callback_data:"ostat:cancelled:"+o.id}]]
    });
  }
}
Deno.serve(async(req)=>{
  if(req.method!=="POST") return new Response("ok");
  if(!token || !webhookSecret || req.headers.get("x-telegram-bot-api-secret-token")!==webhookSecret) return new Response("Unauthorized",{status:401});
  try {
    const update=await req.json();
    const msg=update.message;
    const cb=update.callback_query;
    if(cb){
      const user=String(cb.from.id),chat=cb.message.chat.id;
      await fetch(api("answerCallbackQuery"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({callback_query_id:cb.id})});
      if(!admins.includes(user)) return new Response("ok");
      const data=String(cb.data||"");
      if(data==="photos_done"){
        const session=await getSession(Number(user));
        if(session?.step!=="photo_collect") return new Response("ok");
        const images=Array.isArray((session.draft as any)?.images)?(session.draft as any).images:[];
        if(!images.length){await send(chat,"Сначала отправьте хотя бы одну фотографию.");return new Response("ok");}
        await saveSession(Number(user),chat,"name",session.draft);
        await send(chat,"Фото сохранены ("+images.length+"). Шаг 2. Напишите название товара.");
      } else if(data.startsWith("cat:")){
        const session=await getSession(Number(user));
        if(session?.step==="category"){
          const d={...session.draft,category:data.slice(4)};
          await saveSession(Number(user),chat,"originality",d);
          await send(chat,"Это оригинальный товар?",{inline_keyboard:[[{text:"Да, оригинал ✓",callback_data:"origin:yes"},{text:"Нет, копия LUX",callback_data:"origin:no"}]]});
        }
      } else if(data.startsWith("origin:")){
        const session=await getSession(Number(user));
        if(session?.step!=="originality") return new Response("ok");
        const d={...session.draft,is_original:data==="origin:yes"};
        await saveSession(Number(user),chat,"confirm",d);
        await send(chat,"Проверьте товар:\n\n"+d.name+"\n"+d.description+"\nЦена: "+d.price+" сомони\nКатегория: "+d.category+"\nСтатус: "+(d.is_original?"✓ Оригинал":"Копия LUX"),{inline_keyboard:[[{text:"Опубликовать",callback_data:"publish"},{text:"Отмена",callback_data:"cancel"}]]});
      } else if(data==="publish"){
        const session=await getSession(Number(user));
        if(session?.step!=="confirm") return new Response("ok");
        const d=session.draft as any;
        const {error}=await db.from("products").insert({name:d.name,description:d.description,price:Number(d.price),category:d.category,image:d.image,images:Array.isArray(d.images)?d.images:[d.image].filter(Boolean),is_original:Boolean(d.is_original),is_available:true});
        if(error) throw error;
        await saveSession(Number(user),chat,"idle",{});
        await send(chat," Товар опубликован и появился в каталоге сайта.",keyboard);
      } else if(data==="cancel"){
        await saveSession(Number(user),chat,"idle",{});
        await send(chat,"Действие отменено.",keyboard);
      } else if(data.startsWith("pprice:")){
        const id=data.slice(7);
        await saveSession(Number(user),chat,"edit_price",{product_id:id});
        await send(chat,"Отправьте новую цену в сомони (только число).");
      } else if(data.startsWith("ptoggle:")){
        const id=data.slice(8);
        const {data:p,error}=await db.from("products").select("is_available,name").eq("id",id).single();
        if(error) throw error;
        const {error:updateError}=await db.from("products").update({is_available:!p.is_available}).eq("id",id);
        if(updateError) throw updateError;
        await send(chat,(p.is_available?"Товар скрыт из каталога: ":"Товар снова доступен: ")+p.name,keyboard);
      } else if(data.startsWith("pdel:")){
        const id=data.slice(5);
        await send(chat,"Удалить этот товар без возможности восстановления?",{inline_keyboard:[[{text:"Да, удалить",callback_data:"pdelete:"+id},{text:"Отмена",callback_data:"cancel"}]]});
      } else if(data.startsWith("pdelete:")){
        const id=data.slice(8);
        const {error}=await db.from("products").delete().eq("id",id);
        if(error) throw error;
        await send(chat,"Товар удалён.",keyboard);
      } else if(data.startsWith("ostat:")){
        const [,status,id]=data.split(":");
        if(!["confirmed","completed","cancelled"].includes(status)) return new Response("ok");
        const {error}=await db.from("orders").update({status}).eq("id",id);
        if(error) throw error;
        await send(chat,"Статус заказа обновлён: "+({confirmed:"подтверждён",completed:"завершён",cancelled:"отменён"} as Record<string,string>)[status],keyboard);
      }
      return new Response("ok");
    }
    if(!msg) return new Response("ok");
    const user=String(msg.from.id),chat=msg.chat.id;
    if(!admins.includes(user)){await send(chat,"Доступ закрыт.");return new Response("ok");}
    const text=String(msg.text||"").trim();
    if(text==="/start"){await saveSession(Number(user),chat,"idle",{});await send(chat,"Хушбӯй · Панель управления\n\nДобавляйте товары, меняйте цены и наличие, просматривайте заказы.",keyboard);return new Response("ok");}
    if(text==="Добавить товар"){await saveSession(Number(user),chat,"photo",{});await send(chat,"Шаг 1 из 5. Отправьте фотографию товара.");return new Response("ok");}
    if(text==="Товары"){await showProducts(chat);return new Response("ok");}
    if(text==="Новые заказы"){await showOrders(chat);return new Response("ok");}
    const session=await getSession(Number(user));
    if(!session) {await send(chat,"Нажмите /start, чтобы открыть меню.",keyboard);return new Response("ok");}
    const draft=session.draft||{};
    if(session.step==="photo" || session.step==="photo_collect"){
      if(!msg.photo?.length){await send(chat,"Отправьте фотографию товара. Можно прислать несколько фото по одному или альбомом.");return new Response("ok");}
      const image=await photoUrl(msg.photo[msg.photo.length-1].file_id);
      const images=Array.isArray((draft as any).images)?(draft as any).images:[];
      const nextImages=[...images,image];
      await saveSession(Number(user),chat,"photo_collect",{...draft,image:draft.image||image,images:nextImages});
      await send(chat,"Фото добавлено. Всего фотографий: "+nextImages.length+". Отправьте ещё или нажмите «Готово, дальше».",{
        inline_keyboard:[[{text:"Готово, дальше",callback_data:"photos_done"}]]
      });return new Response("ok");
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
      await send(chat,"Шаг 5 из 6. Выберите категорию.",{inline_keyboard:categories.map(c=>[{text:c,callback_data:"cat:"+c}])});return new Response("ok");
    }
    if(session.step==="edit_price"){
      const price=Number(text.replace(",","."));
      if(!Number.isFinite(price)||price<0){await send(chat,"Введите корректную цену, например 150.");return new Response("ok");}
      const {error}=await db.from("products").update({price}).eq("id",draft.product_id);
      if(error) throw error;
      await saveSession(Number(user),chat,"idle",{});
      await send(chat,"Цена обновлена.",keyboard);return new Response("ok");
    }
    await send(chat,"Используйте кнопки меню.",keyboard);
    return new Response("ok");
  } catch(error) {
    console.error(error);
    return new Response("ok");
  }
});