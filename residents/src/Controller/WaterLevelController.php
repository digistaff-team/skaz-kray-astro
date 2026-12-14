<?php
declare(strict_types=1);
namespace SkazResidents\Controller;

use SkazResidents\Auth;
use SkazResidents\Csrf;
use SkazResidents\Service\WaterLevel;
use SkazResidents\Repository\FamilyRepository;

/**
 * Панель «Уровень воды в Шебше» — содержимое модального окна на главной
 * приложения (иконка-капля в хедере, рядом с картой). Отдаёт только фрагмент
 * HTML: оверлей подгружает его при первом открытии, чтобы замер не спрашивали
 * на каждой странице портала (так же лениво, как картинка карты).
 */
final class WaterLevelController
{
    public function __construct(
        private WaterLevel $water = new WaterLevel(),
        private FamilyRepository $families = new FamilyRepository()
    ) {}

    public function panel(): void
    {
        Auth::requireLogin();
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store');   // замер живёт час, кешировать фрагмент нечего
        // По UTC, как хранятся замеры (src/timezone.php): приложение живёт по Москве.
        $water = $this->water->panel(gmdate('Y-m-d H:i:s'));
        require __DIR__ . '/../templates/partials/water_panel.php';
    }

    /**
     * Переключить подписку текущей семьи на личные алерты воды (чек-бокс
     * «Получать уведомления» в этой же модалке). Отдаёт JSON {enabled: bool}.
     */
    public function toggleAlerts(): void
    {
        Auth::requireLogin();
        Csrf::guard();
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        $enabled = ($_POST['enabled'] ?? '') === '1';
        $familyId = Auth::id();
        if ($familyId === null) {
            http_response_code(401);
            echo json_encode(['error' => 'Нужен вход в портал']);
            return;
        }
        $this->families->setWaterAlerts($familyId, $enabled);
        echo json_encode(['enabled' => $enabled]);
    }
}
