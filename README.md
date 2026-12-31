# Smart Alarm Panel

پنل وب فارسی و RTL برای کنترل برنامه‌ها و زنگ‌های اپ اندروید از طریق Firebase.

## راه‌اندازی
1. در Firebase پروژه بسازید و Authentication > Email/Password را فعال کنید.
2. فقط کاربر مالک را در Authentication بسازید.
3. Cloud Firestore را بسازید.
4. در `firestore.rules` مقدار `REPLACE_WITH_OWNER_EMAIL` را با ایمیل مالک عوض و Rules را منتشر کنید.
5. یک Web App در Firebase بسازید و مقادیر آن را در `firebase-config.js` وارد کنید.
6. فایل‌های این پوشه را در مخزن GitHub قرار دهید و GitHub Pages را از شاخه اصلی و پوشه ریشه فعال کنید.
7. در Firebase Authentication > Settings > Authorized domains، دامنه `*.github.io` مربوط به حساب را اضافه کنید.

## مدل داده
- `tasks/{id}`: title, description, scheduledAt, repeat, alertType, priority, status, updatedBy, updatedAt
- `logs/{id}`: taskId, event, note, timestamp
- `settings/global`: aiAutoAdjust, defaultSnoozeMinutes, quietHoursStart, quietHoursEnd, lastAgentCheckAt, lastAppSyncAt

## دستور ایجنت
نمونه در `sample-agent-command.json` است. برای ویرایش تسک موجود، `id` همان سند را داخل آبجکت تسک بگذارید. برای حذف، شناسه‌ها را در `deleteTaskIds` قرار دهید.

## امنیت
رمز عبور و کلید خصوصی داخل مخزن نیست. `firebaseConfig` وب به‌تنهایی مجوز دسترسی نمی‌دهد؛ دسترسی با ورود مالک و Firestore Rules کنترل می‌شود.
