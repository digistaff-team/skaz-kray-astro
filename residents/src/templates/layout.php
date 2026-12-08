<?php use SkazResidents\View; use SkazResidents\Auth; use SkazResidents\Sections; use SkazResidents\Csrf; ?>
<!doctype html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="color-scheme" content="light">
    <title><?= View::e($title) ?> — Сказочный Край</title>
    <link rel="stylesheet" href="/poselenie/assets/residents.css?v=<?= asset_ver('assets/residents.css') ?>">
    <link rel="manifest" href="/poselenie/manifest.webmanifest">
    <meta name="theme-color" content="#008757">
    <link rel="apple-touch-icon" href="/poselenie/assets/icons/icon-192.png">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="default">
    <meta name="apple-mobile-web-app-title" content="Сказочный Край">
    <!-- flatpickr — календарь для input[type="date"] (формат dd.mm.yyyy, отправка YYYY-MM-DD) -->
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css">
    <script src="https://cdn.jsdelivr.net/npm/flatpickr"></script>
    <script src="https://cdn.jsdelivr.net/npm/flatpickr/dist/l10n/ru.js"></script>
    <script>
      // Как открыт портал: tg | max | web (пусто — сессия от прошлых версий).
      // Клиентский код по этому признаку решает, идти ли за SDK мессенджера:
      // чужой SDK бесполезен, а запрос к нему может висеть до таймаута.
      window.SkazPlatform = '<?= View::e(\SkazResidents\Auth::platform()) ?>';
    </script>
    <script>
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('/poselenie/sw.js', { scope: '/' }).catch(function () {});
        });
      }
    </script>
    <script>
      // Инициализация flatpickr на всех полях даты в разделе жителей
      document.addEventListener('DOMContentLoaded', function () {
        if (typeof flatpickr === 'undefined') { return; }
        document.querySelectorAll('input[type="date"]').forEach(function (el) {
          var originalValue = el.value;
          flatpickr(el, {
            dateFormat: 'd.m.Y',
            altInput: true,
            altFormat: 'd.m.Y',
            locale: flatpickr.l10ns.ru,
            allowInput: true,
            disableMobile: true,
            onReady: function (selectedDates, dateStr, instance) {
              if (originalValue) {
                instance.setDate(originalValue, false);
              }
            }
          });
        });
      });
    </script>
</head>
<body>
<header class="res-header">
    <a class="res-logo" href="/">Сказочный Край</a>
    <details class="res-menu">
    <summary class="res-menu-btn" aria-label="Меню" title="Меню"><span class="res-menu-ico"></span></summary>
    <nav class="res-nav">
        <?php if (Auth::id() !== null): ?>
            <?php /* Первым: это то, что ждёт ответа. Число — на всех страницах (MyTasks
                     считает один раз за запрос и при сбое отдаёт пустой список). */ ?>
            <?php $taskCount = count(\SkazResidents\Service\MyTasks::forCurrent()); ?>
            <a href="/poselenie/dela">Мои дела<?php if ($taskCount > 0): ?> <span class="res-nav-count"><?= $taskCount ?></span><?php endif; ?></a>
        <?php endif; ?>
        <?php if (Auth::id() !== null): ?>
            <?php if (Sections::isEnabled('dnevniki')): ?><a href="/poselenie/dnevniki">Дневники поместий</a><?php endif; ?>
        <?php else: ?>
            <a href="/dnevniki-pomestiy/">Дневники поместий</a>
        <?php endif; ?>
        <?php /* Вошедшему — внутренняя ярмарка: на публичной /yarmarka/ только товары
                 «на сайте», объявлений «только соседям» там нет. */ ?>
        <?php if (Auth::id() !== null): ?>
            <?php if (Sections::isEnabled('yarmarka')): ?><a href="/poselenie/yarmarka">Ярмарка</a><?php endif; ?>
        <?php else: ?>
            <a href="/yarmarka/">Ярмарка</a>
        <?php endif; ?>
        <?php if (Sections::isEnabled('instrumenty')): ?><a href="/poselenie/instrumenty">Инструменты</a><?php endif; ?>
        <?php if (Sections::isEnabled('knigi')): ?><a href="/poselenie/knigi">Книги</a><?php endif; ?>
        <?php if (Sections::isEnabled('poezdki')): ?><a href="/poselenie/poezdki">Поездки</a><?php endif; ?>
        <?php if (Sections::isEnabled('zakupki')): ?><a href="/poselenie/zakupki">Закупки</a><?php endif; ?>
        <?php if (Auth::id() !== null): ?>
            <?php if (Sections::isEnabled('sosedi')): ?><a href="/poselenie/sosedi">Соседи</a><?php endif; ?>
            <a href="/poselenie/moye-pomestie">Наше поместье</a>
            <a href="/poselenie/app">Приложение</a>
            <?php if (Sections::isEnabled('obshchiy-dom')): ?><a href="/poselenie/obshchiy-dom">Общий дом</a><?php endif; ?>
            <?php if (Auth::isEditor()): ?><a href="/poselenie/moderation">Модерация</a><?php endif; ?>
            <?php if (Auth::isAdmin()): ?><a href="/poselenie/moderation/razdely">Разделы</a><?php endif; ?>
            <?php /* Рассылка — внутри раздела модерации: пункт ведёт туда же. */ ?>
            <?php if (Auth::isAdmin()): ?><a href="/poselenie/moderation/rassylka">Рассылка</a><?php endif; ?>
            <a href="/poselenie/vyhod?t=<?= View::e(Csrf::token()) ?>">Выход</a>
        <?php else: ?>
            <a href="/poselenie/vhod">Вход для жителей</a>
        <?php endif; ?>
    </nav>
    </details>
</header>
<main class="res-main">
    <?php require __DIR__ . '/partials/flash.php'; ?>
    <?= $content ?>
</main>
<footer class="res-footer">
    <p><button type="button" class="res-maplink js-map-open">Поселение родовых поместий «Сказочный Край»</button></p>
</footer>

<?php require __DIR__ . '/partials/map.php'; ?>

<?php require __DIR__ . '/partials/confirm.php'; ?>
<?php require __DIR__ . '/partials/photo-shrink.php'; ?>
<?php require __DIR__ . '/partials/submit-guard.php'; ?>
</body>
</html>
