# Privacy Policy · Політика конфіденційності · Политика конфиденциальности

App: **Monitor for LuxPower** (package `app.myinverter`) · Effective 13 December 2026
Developer: serviszbirka-droid · <https://github.com/serviszbirka-droid> · serviszbirka@gmail.com · +380960019913

How to delete your account: [delete-account](delete-account.html)

---

## English

### Summary

The app does not send your data to the developer. The developer has no servers that receive anything from the app.
Everything you enter — to sign in, to create an account or to add a station — goes only to the inverter
manufacturer's server (LuxPower, `*.luxpowertek.com`). The app contains no ads, analytics or third-party tracking.

This is an unofficial app: it is not affiliated with the inverter manufacturer. You use it at your own risk and
are responsible for your actions in it.

### What data the app uses

| Data | Why | Where it is stored | Where it is sent |
|---|---|---|---|
| Login and password of your inverter account | to read your inverter's data and change its settings | only on your device, encrypted (key in Android Keystore) | only to the LuxPower server over an encrypted connection |
| Inverter readings (power, charge, energy, outage history) | to show them on screen | only on your device | nowhere |
| Inverter settings you change | to write them to the inverter | not stored | to the LuxPower server |
| App settings (language, tariff, battery capacity, screen orientation) | so the app works the way you set it up | only on your device | nowhere |

### Creating an account and adding a station

You can create a LuxPower account and register a new station directly in the app. What you enter — login, password,
email address, station name, country, time zone, serial number and PIN of the Wi-Fi module, and an installer code if
you have one — is sent only to the LuxPower server, exactly as when registering on the manufacturer's website.
The developer does not receive this data. Only the login and password are kept on the device (encrypted) so you stay
signed in. If you enter an installer code, the owner of that code sees the stations registered with it; if
"remote support" is on, they can also change their settings.

### Installer account

If you sign in with an installer or distributor account, the app shows your customers' stations the same way the
manufacturer's website does: name, model, serial number, owner name, status and readings. This data is only displayed
and is not stored anywhere except on the screen; only the battery capacity of each opened station is remembered on the
device. An invitation message is sent to a customer only when you send it yourself via Telegram, WhatsApp or copy it.

### Support

The "Support in Telegram" button opens a chat in Telegram. The app does not send anything there itself; you decide
what to write.

### Demo mode

In demo mode the app runs on built-in made-up data, does not connect to any inverter or server, and sends nothing anywhere.

### Home screen widget, notifications and Wear OS watch

- **Widget and background check.** The home screen widget shows readings that the app already received. If the widget is on the home screen or power notifications are on, the app asks the inverter maker's server for fresh readings about every 15 minutes in the background, using your sign-in. The readings stay on your device.
- **Power notifications** ("Power went out / Power is back") are on by default; you can turn them off in Settings → Power alerts. They are created on your phone from the same readings; nothing is sent anywhere.
- **Watch.** If you install the app on a Wear OS watch, the phone app sends to that watch your inverter account sign-in (server, login, password, inverter serial number) and the settings it needs (battery capacity, discharge limit, language). It goes directly between your paired phone and watch, only to a watch with this app installed. On the watch the sign-in is stored encrypted (Android Keystore) and is used only to get readings from the inverter maker's server. Signing out on the phone signs the watch out too; uninstalling the watch app deletes its data.
- **Rating.** Sometimes the app may show Google Play's standard rating window. The rating and review are handled by Google under its own policy; the app does not see them.

### Permissions

- network access and network state — to get readings from the inverter maker's server;
- run at startup — so the widget and notifications keep working after the phone restarts;
- notifications — on Android 13 and newer the system asks once, when the app first receives readings from your inverter; you can change your answer in the phone settings.

### Deleting your data

- "Settings → Sign out" removes the saved login and password.
- Uninstalling the app removes all its data from the device. No backups of this data are made.

### Deleting your account

The account is stored on the LuxPower portal, not by the app developer. You can delete it in the app:
**Settings → Delete account** — enter the password and confirm. Step-by-step instructions, including deletion without
the app, are on the page [How to delete your Monitor for LuxPower account](delete-account.html).

### Children

The app is not intended for children and does not collect their data.

---

## Українська

### Коротко

Застосунок не надсилає ваших даних розробникові. У розробника немає серверів, на які щось надсилається.
Усе, що ви вводите — щоб увійти, створити обліковий запис або додати станцію, — потрапляє лише на сервер виробника
інвертора (LuxPower, `*.luxpowertek.com`). У застосунку немає реклами, аналітики та сторонніх модулів відстеження.

Застосунок неофіційний: він не пов'язаний із виробником інверторів. Ви користуєтеся ним на власний ризик
і самі відповідаєте за свої дії в ньому.

### Які дані використовує застосунок

| Дані | Навіщо | Де зберігаються | Куди передаються |
|---|---|---|---|
| Логін і пароль облікового запису інвертора | щоб отримувати показники та змінювати налаштування вашого інвертора | лише на вашому пристрої, у зашифрованому вигляді (ключ в Android Keystore) | лише на сервер LuxPower захищеним з'єднанням |
| Показники інвертора (потужність, заряд, енергія, історія відключень) | щоб показувати їх на екрані | лише на вашому пристрої | нікуди |
| Налаштування інвертора, які ви змінюєте | щоб записати їх в інвертор | не зберігаються | на сервер LuxPower |
| Налаштування застосунку (мова, тариф, ємність акумулятора, орієнтація екрана) | щоб застосунок працював так, як ви налаштували | лише на вашому пристрої | нікуди |

### Створення облікового запису й додавання станції

Обліковий запис LuxPower і нову станцію можна створити прямо в застосунку. Те, що ви вводите — логін, пароль,
електронна пошта, назва станції, країна, часовий пояс, серійний номер і PIN Wi-Fi-модуля, код установника, якщо він
є, — надсилається лише на сервер LuxPower, так само як під час реєстрації на сайті виробника. Розробник цих даних не
отримує. На пристрої зберігаються лише логін і пароль (у зашифрованому вигляді), щоб ви залишалися в обліковому
записі. Якщо ви вказали код установника, власник цього коду бачить станції, зареєстровані з ним; якщо ввімкнено
«віддалену підтримку», він може також змінювати їхні налаштування.

### Обліковий запис установника

Якщо ви входите під обліковим записом установника чи дистриб'ютора, застосунок показує станції ваших клієнтів так
само, як сайт виробника: назву, модель, серійний номер, ім'я власника, стан і показники. Ці дані лише показуються
й ніде, крім екрана, не зберігаються; на пристрої запам'ятовується тільки ємність акумулятора кожної відкритої
станції. Повідомлення-запрошення потрапляє до клієнта лише тоді, коли ви самі надішлете його через Telegram, WhatsApp
або скопіюєте.

### Підтримка

Кнопка «Підтримка в Telegram» відкриває чат у Telegram. Сам застосунок нічого туди не надсилає — що написати,
вирішуєте ви.

### Демо-режим

У демо-режимі застосунок працює на вбудованих вигаданих даних, не підключається до інвертора чи сервера й нічого нікуди не надсилає.

### Віджет, сповіщення та годинник Wear OS

- **Віджет і фонова перевірка.** Віджет на головному екрані показує показання, які застосунок уже отримав. Якщо віджет є на екрані або ввімкнені сповіщення про світло, застосунок у фоні приблизно раз на 15 хвилин запитує свіжі показання на сервері виробника інвертора з вашим входом. Показання залишаються на вашому пристрої.
- **Сповіщення про світло** («Світло зникло / повернулося») за замовчуванням увімкнені; вимкнути їх можна в «Налаштування → Сповіщення про світло». Вони створюються на телефоні з тих самих показань і нікуди не надсилаються.
- **Годинник.** Якщо ви встановили застосунок на годинник Wear OS, застосунок на телефоні передає на цей годинник вхід до облікового запису інвертора (сервер, логін, пароль, серійний номер інвертора) та потрібні налаштування (ємність акумулятора, поріг розряду, мову). Передача йде напряму між вашими спареними телефоном і годинником і лише на годинник, де встановлено цей застосунок. На годиннику вхід зберігається зашифрованим (Android Keystore) і використовується лише для отримання показань із сервера виробника інвертора. Вихід на телефоні — це вихід і на годиннику; видалення застосунку з годинника видаляє його дані.
- **Оцінка.** Іноді застосунок може показати стандартне вікно Google Play для оцінки. Оцінку й відгук обробляє Google за своєю політикою; застосунок їх не бачить.

### Дозволи

- доступ до мережі та її стану — щоб отримувати показання із сервера виробника інвертора;
- запуск після ввімкнення телефона — щоб віджет і сповіщення працювали після перезавантаження;
- сповіщення — на Android 13 і новіших система запитує один раз, коли застосунок уперше отримав показання інвертора; відповідь можна змінити в налаштуваннях телефона.

### Як видалити дані

- «Налаштування → Вийти з облікового запису» — видаляє збережені логін і пароль.
- Видалення застосунку — видаляє всі його дані з пристрою. Резервні копії цих даних не створюються.

### Як видалити обліковий запис

Обліковий запис зберігається на порталі LuxPower, а не в розробника застосунку. Видалити його можна в застосунку:
**Налаштування → Видалити обліковий запис** — введіть пароль і підтвердьте. Покрокова інструкція, зокрема як
видалити без застосунку, — на сторінці [Як видалити обліковий запис Monitor for LuxPower](delete-account.html).

### Діти

Застосунок не призначений для дітей і не збирає їхніх даних.

---

## Русский

### Коротко

Приложение не отправляет ваши данные разработчику. У разработчика нет серверов, на которые что-либо отправляется.
Всё, что вы вводите — чтобы войти, создать учётную запись или добавить станцию, — уходит только на сервер
производителя инвертора (LuxPower, `*.luxpowertek.com`). В приложении нет рекламы, аналитики и сторонних модулей
отслеживания.

Приложение неофициальное: оно не связано с производителем инверторов. Вы пользуетесь им на свой риск
и сами отвечаете за свои действия в нём.

### Какие данные использует приложение

| Данные | Зачем | Где хранятся | Куда передаются |
|---|---|---|---|
| Логин и пароль от учётной записи инвертора | чтобы получать показания и менять настройки вашего инвертора | только на вашем устройстве, в зашифрованном виде (ключ в Android Keystore) | только на сервер LuxPower по защищённому соединению |
| Показания инвертора (мощность, заряд, энергия, история отключений) | чтобы показывать их на экране | только на вашем устройстве | никуда |
| Настройки инвертора, которые вы меняете | чтобы записать их в инвертор | не хранятся | на сервер LuxPower |
| Настройки приложения (язык, тариф, ёмкость аккумулятора, ориентация экрана) | чтобы приложение работало так, как вы настроили | только на вашем устройстве | никуда |

### Создание учётной записи и добавление станции

Учётную запись LuxPower и новую станцию можно создать прямо в приложении. То, что вы вводите — логин, пароль,
электронная почта, название станции, страна, часовой пояс, серийный номер и PIN Wi-Fi-модуля, код установщика, если
он есть, — отправляется только на сервер LuxPower, так же как при регистрации на сайте производителя. Разработчик
эти данные не получает. На устройстве хранятся только логин и пароль (в зашифрованном виде), чтобы вы оставались в
учётной записи. Если вы указали код установщика, владелец этого кода видит станции, зарегистрированные с ним; если
включена «удалённая поддержка», он может и менять их настройки.

### Учётная запись установщика

Если вы входите под учётной записью установщика или дистрибьютора, приложение показывает станции ваших клиентов так
же, как сайт производителя: название, модель, серийный номер, имя владельца, состояние и показания. Эти данные только
отображаются и нигде, кроме экрана, не сохраняются; на устройстве запоминается лишь ёмкость аккумулятора каждой
открытой станции. Сообщение-приглашение уходит клиенту только тогда, когда вы сами отправите его через Telegram,
WhatsApp или скопируете.

### Поддержка

Кнопка «Поддержка в Telegram» открывает чат в Telegram. Само приложение ничего туда не отправляет — что написать,
решаете вы.

### Демо-режим

В демо-режиме приложение работает на встроенных вымышленных данных, не подключается к инвертору или серверу и ничего никуда не отправляет.

### Виджет, уведомления и часы Wear OS

- **Виджет и фоновая проверка.** Виджет на главном экране показывает показания, которые приложение уже получило. Если виджет есть на экране или включены уведомления о свете, приложение в фоне примерно раз в 15 минут запрашивает свежие показания на сервере производителя инвертора с вашим входом. Показания остаются на вашем устройстве.
- **Уведомления о свете** («Свет пропал / вернулся») по умолчанию включены; выключить их можно в «Настройки → Уведомления о свете». Они создаются на телефоне из тех же показаний и никуда не отправляются.
- **Часы.** Если вы установили приложение на часы Wear OS, приложение на телефоне передаёт на эти часы вход в учётную запись инвертора (сервер, логин, пароль, серийный номер инвертора) и нужные настройки (ёмкость аккумулятора, порог разряда, язык). Передача идёт напрямую между вашими сопряжёнными телефоном и часами и только на часы, где установлено это приложение. На часах вход хранится зашифрованным (Android Keystore) и используется только для получения показаний с сервера производителя инвертора. Выход на телефоне — это выход и на часах; удаление приложения с часов удаляет его данные.
- **Оценка.** Иногда приложение может показать стандартное окно Google Play для оценки. Оценку и отзыв обрабатывает Google по своей политике; приложение их не видит.

### Разрешения

- доступ в сеть и к её состоянию — чтобы получать показания с сервера производителя инвертора;
- запуск после включения телефона — чтобы виджет и уведомления работали после перезагрузки;
- уведомления — на Android 13 и новее система спрашивает один раз, когда приложение впервые получило показания инвертора; ответ можно изменить в настройках телефона.

### Как удалить данные

- «Настройки → Выйти из учётной записи» — удаляет сохранённые логин и пароль.
- Удаление приложения — удаляет все его данные с устройства. Резервные копии этих данных не создаются.

### Как удалить учётную запись

Учётная запись хранится на портале LuxPower, а не у разработчика приложения. Удалить её можно в приложении:
**Настройки → Удалить учётную запись** — введите пароль и подтвердите. Пошаговая инструкция, в том числе как удалить
без приложения, — на странице [Как удалить учётную запись Monitor for LuxPower](delete-account.html).

### Дети

Приложение не предназначено для детей и не собирает их данные.
