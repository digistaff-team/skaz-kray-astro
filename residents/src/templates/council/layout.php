<?php use SkazResidents\{View, CouncilAuth, Csrf}; ?>
<!doctype html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title><?= View::e($title) ?> — Сказочный Край</title>
    <link rel="stylesheet" href="/poselenie/assets/residents.css?v=<?= asset_ver('assets/residents.css') ?>">
    <link rel="manifest" href="/poselenie/manifest-sovet.webmanifest">
    <meta name="theme-color" content="#008757">
    <link rel="apple-touch-icon" href="/poselenie/assets/icons/icon-192.png">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="default">
    <meta name="apple-mobile-web-app-title" content="Совет">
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
      // Инициализация flatpickr на всех полях даты в Совете
      document.addEventListener('DOMContentLoaded', function () {
        if (typeof flatpickr === 'undefined') { return; }
        document.querySelectorAll('input[type="date"]').forEach(function (el) {
          // Сохраняем исходное значение (YYYY-MM-DD) в data-атрибуте
          var originalValue = el.value;
          // flatpickr сам создаст скрытый input с name, который будет сабмитить YYYY-MM-DD
          flatpickr(el, {
            dateFormat: 'd.m.Y',
            altInput: true,
            altFormat: 'd.m.Y',
            locale: flatpickr.l10ns.ru,
            allowInput: true,
            disableMobile: true, // используем свой календарь и на мобильных
            onReady: function (selectedDates, dateStr, instance) {
              // Если было значение — установим его
              if (originalValue) {
                instance.setDate(originalValue, false);
              }
            },
            onChange: function (selectedDates, dateStr, instance) {
              // dateStr в формате YYYY-MM-DD — flatpickr пишет его в hidden input с тем же name
            }
          });
        });
      });
    </script>
</head>
<body>
<header class="res-header">
    <a class="res-logo" href="/sovet">Попечительский совет<span class="sovet-sub">внутренний портал</span></a>
    <details class="res-menu">
    <summary class="res-menu-btn" aria-label="Меню" title="Меню"><span class="res-menu-ico"></span></summary>
    <nav class="res-nav">
        <?php if (CouncilAuth::id() !== null): ?>
            <a href="/sovet">Главная</a>
            <a href="/sovet/povestka">Повестка</a>
            <a href="/sovet/napravleniya">Направления</a>
            <a href="/sovet/zadachi">Текущие задачи</a>
            <a href="/sovet/buhgalteriya">Бухгалтерия</a>
            <?php if (CouncilAuth::isAdmin()): ?><a href="/sovet/upravlenie">Участники</a><?php endif; ?>
            <a href="/sovet/parol">Пароль</a>
            <a href="/sovet/vyhod?t=<?= View::e(Csrf::token()) ?>">Выход</a>
        <?php else: ?>
            <a href="/">На сайт</a>
            <a href="/sovet/vhod">Вход</a>
        <?php endif; ?>
    </nav>
    </details>
</header>
<main class="res-main sovet-main">
    <?php
        // Навигация «Назад» / «На главную» — на всех внутренних страницах Совета,
        // кроме самой главной и экранов входа (только для вошедших). Партиал тот
        // же, что у раздела жителей, только главная своя.
        $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
        if (CouncilAuth::id() !== null && $path !== '/sovet' && $path !== '/sovet/'):
            $backFallback = '/sovet';
            $homeUrl = '/sovet';
            require __DIR__ . '/../partials/back.php';
        endif;
    ?>
    <?php require __DIR__ . '/../partials/flash.php'; ?>
    <?= $content ?>
</main>
<footer class="res-footer">
</footer>
<?php require __DIR__ . '/../partials/confirm.php'; ?>
<?php require __DIR__ . '/../partials/photo-shrink.php'; ?>
<?php require __DIR__ . '/../partials/submit-guard.php'; ?>
</body>
</html>
