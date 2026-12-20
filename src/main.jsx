import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, Menu, Minus, Plus, Search, ShoppingBag, SlidersHorizontal, Sparkles, X } from "lucide-react";
import "./styles.css";
import brandLogo from "../IMG_8157.png";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const categories = ["Все товары", "Парфюмерия", "Макияж", "Уход за лицом", "Уход за волосами", "Ногти", "Аксессуары"];
function App(){
  const [products,setProducts]=useState([]);
  const [activeCategory,setActiveCategory]=useState("Все товары");
  const [query,setQuery]=useState("");
  const [cart,setCart]=useState([]);
  const [cartOpen,setCartOpen]=useState(false);
  const [checkoutOpen,setCheckoutOpen]=useState(false);
  const [mobileMenu,setMobileMenu]=useState(false);
  const [loading,setLoading]=useState(false);
  const [notice,setNotice]=useState("");
  const [form,setForm]=useState({name:"",phone:"",address:"",comment:""});
  const [sort,setSort]=useState("featured");
  const [selectedProduct,setSelectedProduct]=useState(null);
  const [galleryIndex,setGalleryIndex]=useState(0);
  const [promoInput,setPromoInput]=useState("");
  const [promoCode,setPromoCode]=useState("");
  const [promoMessage,setPromoMessage]=useState("");
  const promoDeadline=new Date("2027-01-02T00:00:00+05:00");
  const promoApplied=promoCode==="NEWYEAR15"&&new Date()<promoDeadline;
  function applyPromo(){
    const code=promoInput.trim().toUpperCase();
    if(new Date()>=promoDeadline){setPromoCode("");setPromoMessage("Срок действия акции завершён.");return;}
    if(code!=="NEWYEAR15"){setPromoCode("");setPromoMessage("Такого промокода нет. Проверьте написание.");return;}
    setPromoCode(code);setPromoInput(code);setPromoMessage("Промокод применён. Скидка 15% учтена.");
  }

  useEffect(()=>{ if(!supabase)return; supabase.from("products").select("*").eq("is_available",true).order("created_at",{ascending:false}).then(({data,error})=>{if(!error)setProducts(data||[]);}); },[]);
  const visible=useMemo(()=>{
    let list=products.filter(p=>(activeCategory==="Все товары"||p.category===activeCategory)&&((p.name+" "+p.description+" "+p.category).toLowerCase().includes(query.toLowerCase())));
    if(sort==="price-up")list=[...list].sort((a,b)=>a.price-b.price);
    if(sort==="price-down")list=[...list].sort((a,b)=>b.price-a.price);
    if(sort==="featured")list=[...list].sort((a,b)=>(Number(b.is_featured)-Number(a.is_featured)));
    return list;
  },[products,activeCategory,query,sort]);
  const count=cart.reduce((s,i)=>s+i.quantity,0);
  const total=cart.reduce((s,i)=>s+i.price*i.quantity,0);
  const discount=promoApplied?Math.round(total*0.15):0;
  const finalTotal=total-discount;
  const add=(p)=>setCart(old=>{const found=old.find(i=>i.id===p.id);return found?old.map(i=>i.id===p.id?{...i,quantity:i.quantity+1}:i):[...old,{...p,quantity:1}];});
  const change=(id,delta)=>setCart(old=>old.map(i=>i.id===id?{...i,quantity:i.quantity+delta}:i).filter(i=>i.quantity>0));
  const money=(n)=>new Intl.NumberFormat("ru-RU").format(n)+" сомони";
  const productImages=(p)=>Array.isArray(p?.images)&&p.images.length?p.images:[p?.image||p?.image_url].filter(Boolean);
  async function submitOrder(e){
    e.preventDefault();
    if(!cart.length)return;
    setLoading(true);setNotice("");
    const payload={customer_name:form.name,phone:form.phone,address:form.address,comment:form.comment,items:cart.map(({id,name,price,quantity})=>({product_id:id,name,price,quantity})),promo_code:promoApplied?promoCode:"",total:finalTotal};
    try{
      if(supabase){const {data,error}=await supabase.functions.invoke("create-order",{body:payload});if(error)throw error;if(data?.error)throw new Error(data.error);}
      else {const endpoint=import.meta.env.VITE_ORDER_ENDPOINT;if(!endpoint)throw new Error("Заказы пока не подключены. Администратор должен настроить Supabase.");const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});if(!response.ok)throw new Error("Не удалось отправить заказ.");}
      setCart([]);setPromoCode("");setPromoInput("");setPromoMessage("");setCheckoutOpen(false);setCartOpen(false);setForm({name:"",phone:"",address:"",comment:""});setNotice("Заказ отправлен. Мы скоро свяжемся с вами.");
    }catch(err){setNotice(err.message||"Не получилось отправить заказ. Попробуйте ещё раз.");}
    finally{setLoading(false);}
  }
  return <div className="app">
    <div className="announcement">ХУШБУЙ · КРАСОТА В ДЕТАЛЯХ <span>Худжанд · Доставка по городу</span></div>
    <header className="header">
      <button className="icon-btn mobile-only" onClick={()=>setMobileMenu(!mobileMenu)} aria-label="Меню">{mobileMenu?<X/>:<Menu/>}</button>
      <a className="logo-placeholder" href="#" aria-label="Хушбӯй — на главную"><img src={brandLogo} alt="Хушбӯй" /></a>
      <nav className={mobileMenu?"nav nav-open":"nav"}>{["Каталог","О нас","Доставка","Контакты"].map((x,i)=><a key={x} href={i===0?"#catalog":i===1?"#about":i===2?"#delivery":"#footer"} onClick={()=>setMobileMenu(false)}>{x}</a>)}</nav>
      <div className="header-actions"><button className="search-trigger" onClick={()=>document.getElementById("catalog-search")?.focus()}><Search size={17}/><span>Поиск</span></button><button className="bag-btn" onClick={()=>setCartOpen(true)}><ShoppingBag size={19}/><span>Корзина</span><b>{count}</b></button></div>
    </header>

    <main>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line"/> КОЛЛЕКЦИЯ · № 01</div><h1>Красота<br/><em>в деталях.</em></h1><p>Ароматы, уход и косметика, которые хочется выбирать. Эстетика повседневности — в каждой детали.</p><a className="primary-btn" href="#catalog">Смотреть каталог <ArrowUpRight size={17}/></a><div className="hero-note"><span>01 / 03</span><span className="hero-rule"/><span>КРАСОТА КАЖДЫЙ ДЕНЬ</span></div></div>
        <div className="hero-visual"><video className="hero-video" autoPlay muted loop playsInline preload="auto" poster="https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=1500&q=85"><source src="https://videos.pexels.com/video-files/9582238/9582238-hd_1920_1080_25fps.mp4" type="video/mp4"/><source src="https://videos.pexels.com/video-files/7305467/7305467-hd_1920_1080_25fps.mp4" type="video/mp4"/></video><div className="hero-stamp">H<br/>B</div><div className="hero-caption">ТВОЙ СТИЛЬ.<br/>ТВОЙ АРОМАТ.</div></div>
        <div className="hero-index">ВЫБРАНО С ВНИМАНИЕМ К ДЕТАЛЯМ</div>
      </section>

      <section className="newyear-promo" aria-label="Новогодний купон со скидкой 15 процентов">
        <a className="newyear-coupon" href="#catalog">
          <span className="coupon-topline"><span>ХУШБУЙ</span><span>HOLIDAY EDITION · 2026</span></span>
          <svg className="coupon-ornament" viewBox="0 0 520 54" fill="none" aria-hidden="true"><path d="M1 27H214M306 27H519" stroke="currentColor" strokeOpacity=".32"/><path d="M260 4L266 20L282 27L266 34L260 50L254 34L238 27L254 20L260 4Z" stroke="currentColor" strokeWidth="1.2"/><circle cx="260" cy="27" r="4" fill="currentColor"/></svg>
          <span className="coupon-heading">НОВОГОДНИЙ КУПОН</span>
          <span className="coupon-discount">−15<span>%</span></span>
          <span className="coupon-code-label">ВАШ ПРОМОКОД</span>
          <span className="coupon-code">NEWYEAR15</span>
          <span className="coupon-bottomline"><span>ДО 01.01.2027</span><span>ВВЕДИТЕ КОД В КОРЗИНЕ <ArrowUpRight size={15}/></span></span>
          <span className="coupon-side-mark">15</span>
        </a>
      </section>

      <section className="film-section" aria-label="Видеоколлекция">
        <div className="film-heading"><div className="eyebrow">ХУШБУЙ · ВИЗУАЛЬНАЯ ИСТОРИЯ</div><h2>Ощути <em>момент.</em></h2><p>Ароматы, текстуры и детали, которые создают настроение.</p></div>
        <div className="film-gallery">
          <article className="film-card film-card-main">
            <video className="film-video" autoPlay muted loop playsInline preload="metadata" poster="https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=1600&q=85"><source src="https://videos.pexels.com/video-files/3141208/3141208-hd_1920_1080_25fps.mp4" type="video/mp4"/></video>
            <div className="film-shade"/><div className="film-overlay"><span>01 / АТМОСФЕРА</span><strong>Ощути<br/>момент.</strong><a href="#catalog">Открыть коллекцию <ArrowUpRight size={16}/></a></div><span className="film-corner">ХУШБУЙ · КРАСОТА В ДЕТАЛЯХ</span>
          </article>
          <div className="film-gallery-side film-gallery-premium">
            <article className="film-card film-card-tall"><video className="film-video" autoPlay muted loop playsInline preload="metadata" poster="https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=1200&q=85"><source src="https://videos.pexels.com/video-files/4154241/4154241-hd_1920_1080_25fps.mp4" type="video/mp4"/></video><div className="film-shade"/><span className="film-card-caption">02 / ИСКУССТВО АРОМАТА</span></article>
          </div>
        </div>
        <div className="film-footnote"><span>ВИЗУАЛЬНАЯ ИСТОРИЯ ХУШБУЙ</span><span>АРОМАТ · УХОД · КРАСОТА</span></div>
      </section>

      <section className="ticker"><div>SCENT <i><Sparkles size={12} strokeWidth={1.5}/></i> SKINCARE <i><Sparkles size={12} strokeWidth={1.5}/></i> MAKEUP <i><Sparkles size={12} strokeWidth={1.5}/></i> HAIRCARE <i><Sparkles size={12} strokeWidth={1.5}/></i> DETAILS <i><Sparkles size={12} strokeWidth={1.5}/></i> SCENT <i><Sparkles size={12} strokeWidth={1.5}/></i> SKINCARE <i><Sparkles size={12} strokeWidth={1.5}/></i> MAKEUP <i><Sparkles size={12} strokeWidth={1.5}/></i></div></section>

      <section className="catalog section" id="catalog">
        <div className="section-head"><div><div className="eyebrow">КОЛЛЕКЦИЯ / 2026</div><h2>Найди своё <em>любимое.</em></h2></div><p>Маленькие детали. Большое настроение.</p></div>
        <div className="catalog-tools"><div className="category-list">{categories.map(c=><button key={c} className={activeCategory===c?"category active":"category"} onClick={()=>setActiveCategory(c)}>{c}</button>)}</div><div className="tool-right"><label className="search-box"><Search size={16}/><input id="catalog-search" placeholder="Найти товар..." value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button onClick={()=>setQuery("")}><X size={14}/></button>}</label><label className="sort-box"><SlidersHorizontal size={15}/><select value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Сначала избранное</option><option value="price-up">Сначала дешевле</option><option value="price-down">Сначала дороже</option></select></label></div></div>
        <div className="product-meta"><span>{String(visible.length).padStart(2,"0")} ПОЗИЦИЙ</span><span>ЦЕНЫ В TJS</span></div>
        <div className="product-grid">{visible.map((p,i)=><article className="product-card" key={p.id}><button className="product-image" onClick={()=>{setSelectedProduct(p);setGalleryIndex(0);}} aria-label={"Открыть "+p.name}><img src={productImages(p)[0]||"https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=85"} alt={p.name}/><span className="image-index">{String(i+1).padStart(2,"0")}</span><span className="quick-add"><ArrowUpRight size={18}/></span></button><div className="product-info"><div><span className="product-category">{p.category}</span><h3>{p.name}</h3>{p.is_original===true?<span className="authenticity-badge authenticity-original"><Check size={12} strokeWidth={3}/> Оригинал</span>:p.is_original===false?<span className="authenticity-badge authenticity-copy">Копия LUX</span>:null}</div><strong>{money(p.price)}</strong></div><button className="add-link" onClick={()=>add(p)}><ShoppingBag size={15} strokeWidth={1.7}/> Добавить в корзину</button></article>)}</div>
        {!visible.length&&<div className="empty-state">Ничего не найдено. Попробуйте изменить запрос.</div>}
      </section>

      

      <section className="manifesto" id="about"><div className="manifesto-number">H / 01</div><div className="manifesto-copy"><div className="eyebrow">О НАС</div><h2>Не больше.<br/><em>Только своё.</em></h2><p>Мы верим, что красота — это не список правил. Это настроение, привычка и детали, которые делают день немного лучше.</p><a href="#catalog" className="text-link">Выбрать своё <ArrowRight size={16}/></a></div><div className="manifesto-photo"><img src="https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=1000&q=85" alt="Средства ухода на светлом фоне"/></div></section>

      <section className="service-strip" id="delivery"><div><span>01 / ДОСТАВКА</span><h3>Доставка по Худжанду</h3><p>Уточним удобное время при подтверждении заказа.</p></div><div><span>02 / ПОМОЩЬ С ВЫБОРОМ</span><h3>Помощь с выбором</h3><p>Подскажем по ассортименту и наличию.</p></div><div><span>03 / УДОБНЫЙ ЗАКАЗ</span><h3>Простой заказ</h3><p>Добавьте товары в корзину — остальное мы уточним.</p></div></section>
    </main>

    <footer id="footer"><div className="footer-top"><a className="logo footer-logo" href="#">Хушбӯй<i></i></a><p>КРАСОТА В ДЕТАЛЯХ.<br/>ХУДЖАНД, ТАДЖИКИСТАН.</p><a href="#catalog" className="footer-up">НАВЕРХ <ArrowUpRight size={16}/></a></div><div className="footer-bottom"><span> Хушбӯй 2026</span><span>СОЗДАНО С ВНИМАНИЕМ К ДЕТАЛЯМ</span><span>INSTAGRAM · TELEGRAM</span></div></footer>

    <button className="floating-cart" onClick={()=>setCartOpen(true)} aria-label={"Открыть корзину, товаров: "+count}><ShoppingBag size={18}/><span>Корзина</span><b>{count}</b></button>
    {notice&&<div className="toast" role="status"><Check size={17}/>{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}
    {selectedProduct&&<div className="overlay product-detail-overlay" onMouseDown={e=>e.target===e.currentTarget&&setSelectedProduct(null)}><section className="product-detail-modal" role="dialog" aria-modal="true" aria-label={selectedProduct.name}><button className="icon-btn product-detail-close" onClick={()=>setSelectedProduct(null)} aria-label="Закрыть"><X/></button><div className="product-detail-gallery"><div className="product-detail-main"><img src={productImages(selectedProduct)[galleryIndex]||productImages(selectedProduct)[0]} alt={selectedProduct.name}/>{productImages(selectedProduct).length>1&&<><button className="gallery-arrow gallery-prev" onClick={()=>setGalleryIndex(i=>(i-1+productImages(selectedProduct).length)%productImages(selectedProduct).length)} aria-label="Предыдущее фото"><ArrowDown style={{transform:"rotate(90deg)"}}/></button><button className="gallery-arrow gallery-next" onClick={()=>setGalleryIndex(i=>(i+1)%productImages(selectedProduct).length)} aria-label="Следующее фото"><ArrowDown style={{transform:"rotate(-90deg)"}}/></button></>}</div>{productImages(selectedProduct).length>1&&<div className="product-thumbnails">{productImages(selectedProduct).map((url,i)=><button key={url+i} className={galleryIndex===i?"selected":""} onClick={()=>setGalleryIndex(i)} aria-label={"Фото "+(i+1)}><img src={url} alt=""/></button>)}</div>}</div><div className="product-detail-info"><span className="product-category">{selectedProduct.category}</span><h2>{selectedProduct.name}</h2>{selectedProduct.is_original===true?<span className="authenticity-badge authenticity-original"><Check size={12} strokeWidth={3}/> Оригинал</span>:selectedProduct.is_original===false?<span className="authenticity-badge authenticity-copy">Копия LUX</span>:null}<p>{selectedProduct.description}</p><strong>{money(selectedProduct.price)}</strong><button className="primary-btn full" onClick={()=>{add(selectedProduct);setSelectedProduct(null);}}>Добавить в корзину <ShoppingBag size={16}/></button><span className="gallery-count">{galleryIndex+1} / {productImages(selectedProduct).length}</span></div></section></div>}
    {cartOpen&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setCartOpen(false)}><aside className="drawer"><div className="drawer-head"><div><span className="eyebrow">ВАШ ВЫБОР</span><h2>Корзина <small>({count})</small></h2></div><button className="icon-btn" onClick={()=>setCartOpen(false)}><X/></button></div>{!cart.length?<div className="cart-empty"><ShoppingBag size={30}/><h3>Пока здесь пусто</h3><p>Добавьте товары, которые вам понравились.</p><button className="primary-btn" onClick={()=>setCartOpen(false)}>Вернуться в каталог <ArrowRight size={16}/></button></div>:<><div className="cart-items">{cart.map(item=><div className="cart-item" key={item.id}><img src={item.image||item.image_url} alt=""/><div className="cart-item-main"><span>{item.category}</span><b>{item.name}</b><strong>{money(item.price)}</strong><div className="quantity"><button onClick={()=>change(item.id,-1)}><Minus size={13}/></button><span>{item.quantity}</span><button onClick={()=>change(item.id,1)}><Plus size={13}/></button></div></div><button className="remove-item" onClick={()=>setCart(c=>c.filter(x=>x.id!==item.id))}><X size={15}/></button></div>)}</div><div className="cart-bottom">
        <div className="promo-entry">
          <div className="promo-entry-title"><span>НОВОГОДНИЙ КУПОН</span><b>−15%</b></div>
          <div className="promo-entry-row"><input aria-label="Промокод" value={promoInput} onChange={e=>{setPromoInput(e.target.value);setPromoCode("");setPromoMessage("");}} onKeyDown={e=>e.key==="Enter"&&(e.preventDefault(),applyPromo())} placeholder="Введите NEWYEAR15"/><button type="button" onClick={applyPromo}>Применить</button></div>
          {promoMessage&&<p className={promoApplied?"promo-success":"promo-error"}>{promoMessage}</p>}
        </div>
        <div className="total-row"><span>Сумма</span><strong>{money(total)}</strong></div>
        {promoApplied&&<div className="total-row discount-row"><span>Скидка 15%</span><strong>−{money(discount)}</strong></div>}
        <div className="total-row final-total-row"><span>К оплате</span><strong>{money(finalTotal)}</strong></div>
        <button className="primary-btn full" onClick={()=>{setCartOpen(false);setCheckoutOpen(true)}}>Оформить заказ <ArrowUpRight size={17}/></button><p>Детали доставки подтвердим после получения заказа.</p></div></>}</aside></div>}
    {checkoutOpen&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setCheckoutOpen(false)}><div className="checkout-modal"><div className="drawer-head"><div><span className="eyebrow">ПОСЛЕДНИЙ ШАГ</span><h2>Оформление заказа</h2></div><button className="icon-btn" onClick={()=>setCheckoutOpen(false)}><X/></button></div><form onSubmit={submitOrder}><label>Ваше имя<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Как к вам обращаться?"/></label><label>Номер телефона<input required type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+992 ..."/></label><label>Адрес доставки<input value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="Район, улица, дом"/></label><label>Комментарий<textarea value={form.comment} onChange={e=>setForm({...form,comment:e.target.value})} placeholder="Пожелания к заказу (необязательно)"/></label><div className="checkout-total"><span>{count} товара</span><b>{money(total)}</b></div>{promoApplied&&<div className="checkout-total checkout-discount"><span>Промокод NEWYEAR15 · скидка 15%</span><b>−{money(discount)}</b></div>}<div className="checkout-total checkout-payable"><span>К оплате</span><b>{money(finalTotal)}</b></div><button className="primary-btn full" disabled={loading}>{loading?"Отправляем...":"Подтвердить заказ"} <ArrowUpRight size={17}/></button><p className="form-note">Нажимая кнопку, вы отправляете заявку на заказ. Мы свяжемся с вами для подтверждения.</p></form></div></div>}
  </div>
}
createRoot(document.getElementById("root")).render(<App/>);