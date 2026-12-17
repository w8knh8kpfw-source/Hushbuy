# Хушбӯй

Премиальный чёрно-белый интернет-магазин косметики, парфюмерии и ухода.

## Что уже есть в проекте

- Адаптивная витрина с поиском, категориями и сортировкой.
- Карточки товаров с ценами в сомони.
- Корзина и форма оформления заказа.
- Схема Supabase для каталога, заказов и состояний Telegram-бота.
- Edge Function `create-order`: проверка позиций, запись заказа и уведомление администраторов в Telegram.
- Edge Function `telegram-admin`: добавление товара пошагово, изменение цены, скрытие/возврат товара, удаление, просмотр новых заказов и смена их статуса.
- Демо-каталог для просмотра интерфейса до подключения базы.

## Стек

React + Vite, Supabase (Postgres + Storage + Edge Functions), Telegram Bot API.

## Локальный запуск

```bash
npm install
cp .env.example .env
npm run dev
```

Для одного лишь просмотра дизайна переменные Supabase не обязательны. Заказы начнут отправляться после настройки backend.

## Настройка Supabase

1. Создайте проект Supabase.
2. Откройте SQL Editor и выполните весь файл `supabase/schema.sql`.
3. Выполнение `supabase/schema.sql` автоматически создаёт публичный bucket `product-images` для отображения фото товаров.
4. Скопируйте Project URL и Publishable key в `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
5. Создайте Telegram-бота через BotFather и узнайте свой Telegram numeric user ID.
6. Добавьте secrets для Supabase Functions:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_ADMIN_IDS` — список разрешённых Telegram user ID через запятую. Указывайте именно ID, не username.
7. Разверните обе Edge Functions:
   - `create-order`
   - `telegram-admin`
8. Установите webhook Telegram на URL функции `telegram-admin`:
   `https://api.telegram.org/bot<ТОКЕН>/setWebhook?url=<SUPABASE_FUNCTION_URL>`
9. Запустите сайт с заполненным `.env`.

## Логотип\n\nВ шапке сайта предусмотрена пустая область под фирменный логотип. Когда файл будет готов, поместите изображение в `public/logo.png` и замените `logo-placeholder` в `src/main.jsx` на изображение с этим путём. Рекомендуемый формат — SVG или PNG с прозрачным фоном.\n\n## Важно

- Никогда не помещайте Telegram bot token или Supabase service-role key во frontend, GitHub или `.env` с VITE-переменными.
- Telegram ID администраторов ограничивает доступ к панели.
- Демо-товары нужны только для предпросмотра. Реальные товары добавляются ботом и хранятся в Supabase.
- В этой версии каталог сайта публично читает только товары с `is_available = true`; записи заказов и сессии бота доступны только серверным функциям.
- Перед запуском проверьте настройки Supabase Storage и Edge Functions secrets. Edge Functions должны быть развёрнуты в отдельном проекте Хушбӯй.
