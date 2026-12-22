<?php
declare(strict_types=1);
namespace SkazResidents;

/**
 * Статические данные Попечительского совета — редактируются здесь, в коде
 * (по решению: доска задач живёт в БД и правится в интерфейсе, а состав,
 * документы, ближайшее собрание и направления — правит разработчик тут).
 *
 * Источник наполнения — эталон C:\Projects\SkazTerem_Care_Council
 * (src/lib/council-data.ts): Приложение 2 к Положению о ПС / протокол 15.07.2026.
 */
final class CouncilData
{
    /**
     * Подпись роли члена совета для интерфейса. Дежурство (is_duty_chair) —
     * переходящая роль, важнее статичной role; отдельный email-аккаунт админа
     * подписывается «Администратор».
     * @param array<string,mixed> $member
     */
    public static function roleLabel(array $member): string
    {
        if (!empty($member['is_duty_chair'])) { return 'Дежурный председатель'; }
        if (($member['role'] ?? '') === 'admin') { return 'Администратор'; }
        return 'Член Совета';
    }

    /** Состав совета: только имена и фамилии членов ПС. */
    public static function members(): array
    {
        return [
            ['name' => 'Сергей Шубин'],
            ['name' => 'Максим Жулидов'],
            ['name' => 'Елена Моисеенко'],
            ['name' => 'Юрий Моисеенко'],
            ['name' => 'Ольга Жулидова'],
            ['name' => 'Александр Бобков'],
            ['name' => 'Наталья Нецветова'],
            ['name' => 'Катерина Шульженко'],
            ['name' => 'Марина Людоговская'],
            ['name' => 'Александр Людоговский'],
            ['name' => 'Екатерина Шубина'],
        ];
    }

    /**
     * Ближайшее собрание. Председатель и секретарь — не постоянные должности,
     * дежурная пара выбирается на каждой встрече.
     */
    public static function nextMeeting(): array
    {
        return [
            'date'          => '7 сентября 2026, 18:00–20:00',
            'place'         => 'Сказочный Терем, 1-й этаж',
            'dutyChair'     => 'Наталья Нецветова',
            'dutySecretary' => 'Александр Бобков',
            'agenda'        => [
                'В процессе формирования',
            ],
        ];
    }

    /** Основные документы (Положение, правила, работы, инструкции). kind — тип/бейдж. */
    public static function documents(): array
    {
        return [
            ['title' => 'Положение о Попечительском совете',        'kind' => 'Положение', 'href' => 'https://docs.google.com/document/d/1SeyM7idSrufAR81c4d4B-vGEZtNiyQe240NWfiME4f0/edit?usp=sharing'],
            ['title' => 'Общие правила пользования Теремом',        'kind' => 'Правила',   'href' => 'https://docs.google.com/document/d/1dTYZLmwyR6KIe74Znr1DPbdQAdL_qiUfvelsn96eQME/edit?usp=drive_link'],
            ['title' => 'Распределение работ по содержанию Терема', 'kind' => 'Работы',    'href' => 'https://docs.google.com/spreadsheets/d/1pxFtEkk8grn80Jhha-xXywo3rCx7QrDbw4eFp0fjXn4/edit?usp=drive_link'],
            ['title' => 'Инструкция по экстренным ситуациям',       'kind' => 'Инструкция', 'href' => 'https://docs.google.com/document/d/1FlgAd0bBoG3ZmM5MAfkxdMXZZLsQs6JRKKgyuDRedYY/edit?usp=sharing'],
        ];
    }

    /** Протоколы собраний (свежие сверху). */
    public static function protocols(): array
    {
        return [
            ['title' => 'Протокол встречи Совета 21.12.2026', 'href' => 'https://docs.google.com/document/d/1E5hxd8bWq_v0t9MLzSyM0g3qTJI_gu1dhvpWJO4xlMM/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 14.12.2026', 'href' => 'https://docs.google.com/document/d/1tpSKmM3ySuWf1QdKQI6sU2XQIzge1KZMmuTahjM3c44/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 07.12.2026', 'href' => 'https://docs.google.com/document/d/1DpNt7DQdoU36RE0rBxqhOfgdQhDaANr_usjV6xr0L7I/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 30.11.2026', 'href' => 'https://docs.google.com/document/d/1CRjPM_3Y9OF-hTwsz61dj3NDEb2NtDxTcEf_O-_GZeA/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 23.11.2026', 'href' => 'https://docs.google.com/document/d/1tPAx-u-g14AtndK1QjdOBeA0IyKE7Cyc-EamD1oJG_M/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 16.11.2026', 'href' => 'https://docs.google.com/document/d/1qsjsE1KfAGsxja5c2CEiSvADrhEPERv5fzTLfaSAv0A/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 09.11.2026', 'href' => 'https://docs.google.com/document/d/1jRwAv8z8y9ov8NQJP2Rtc6bImcZVFMTSTTHoItzps7o/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 26.10.2026', 'href' => 'https://docs.google.com/document/d/1BjloWpwXtNBBiesfSSrT5J9D6YPpj23HwG_VtxJDfek/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 19.10.2026', 'href' => 'https://docs.google.com/document/d/1HXjvRVpAGT8R0qkCZ_hHdczE8f9mU8e-S65hB8ZuBu4/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 12.10.2026', 'href' => 'https://docs.google.com/document/d/1vs9sBGs_FbT7ohZ8Rw3GOopSrNfokIE0jXUFB8yvIdE/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 05.10.2026', 'href' => 'https://docs.google.com/document/d/1_7cXG0V6up1Xq1zemjJwtti4AgpRram4JMNOVeu9x_U/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 28.09.2026', 'href' => 'https://docs.google.com/document/d/1Ix19-Dkq-_HMlImVTEAwnmWukHsSyxVHd5IW4qEo6tA/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 21.09.2026', 'href' => 'https://docs.google.com/document/d/1Di-HRRap_q5jXcA-lwoimTLMhGo7wNjtIJEbTrao3ss/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 14.09.2026', 'href' => 'https://docs.google.com/document/d/10Sw-qPyvz7OpvJ6U754k7hjvWOTKzfj7jOyiCnlioj8/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 07.09.2026', 'href' => 'https://docs.google.com/document/d/1PecerQK3pH13BDITJBHOPW27Uub-v5rJWGPIFHfRQm8/edit?usp=sharing'],
            ['title' => 'Протокол встречи Совета 31.08.2026', 'href' => 'https://docs.google.com/document/d/19jvEIG5hRWNoUV_xorT8Zh0r_0grnO8vp-tFbws1Osk/edit?usp=drive_link'],
            ['title' => 'Протокол встречи Совета 17.08.2026', 'href' => 'https://docs.google.com/document/d/1mMVSirvpxGw7XyOeKqySSsiVJz6xIjzjwf06QHtS2sQ/edit?usp=drive_link'],
            ['title' => 'Протокол встречи Совета 27.07.2026', 'href' => 'https://docs.google.com/document/d/1NfnG7uKJnf_M--jPxmiTA7pRmgF1rI7jNg9cJr3G9U8/edit?usp=drive_link'],
            ['title' => 'Протокол встречи Совета 15.07.2026', 'href' => 'https://docs.google.com/document/d/1ApAg0tzyfVcArr-ifStlQF4LJNGowGVD5kftPYm_sQ4/edit?usp=drive_link'],
        ];
    }

    /**
     * Направления работы. Каждое ведёт один член совета (lead).
     * Задачи направления — регулярные и сезонные работы; статус не ведётся.
     */
    public static function directions(): array
    {
        return [
            [
                'id' => 'cleaning', 'title' => 'Уборка и территория', 'lead' => 'Елена Моисеенко',
                'tasks' => [
                    ['title' => 'Уборка 1-го этажа (еженедельно)',                 'owner' => 'Е. Моисеенко'],
                    ['title' => 'Уборка 2-го этажа (ежемесячно)',                  'owner' => 'Е. Моисеенко'],
                    ['title' => 'Поддержание порядка на придомовой территории',    'owner' => 'Е. Моисеенко'],
                    ['title' => 'Химчистка мягкой мебели (по необходимости)',      'owner' => 'Е. Моисеенко'],
                    ['title' => 'Покос травы на территории участка (по сезону)',    'owner' => 'Н. Нецветова'],
                    ['title' => 'Покос травы на придомовой территории',             'owner' => 'М. Жулидов'],
                    ['title' => 'Уход за цветником внутри озера (по сезону)',       'owner' => 'О. Жулидова'],
                    ['title' => 'Обрезка винограда на веранде (по сезону)',         'owner' => 'Е. Моисеенко'],
                    ['title' => 'Обрезка ягодников за Теремом',                     'owner' => 'Е. Моисеенко'],
                    ['title' => 'Снятие, стирка, глажка и развешивание штор и тюля (ежегодно)', 'owner' => 'Е. Шубина'],
                    ['title' => 'Вывоз мусора (ежемесячно)',                       'owner' => 'М. Людоговская'],
                ],
            ],
            [
                'id' => 'engineering', 'title' => 'Инженерия и коммуникации', 'lead' => 'Александр Людоговский',
                'tasks' => [
                    ['title' => 'Замена фильтров воды в доме (ежемесячно)',         'owner' => 'А. Людоговский'],
                    ['title' => 'Болты на стульях и качелях веранды (ежемесячно)',  'owner' => 'М. Жулидов'],
                    ['title' => 'Обработка фасада дома маслом (ежегодно)',          'owner' => 'А. Людоговский, Н. Нецветова'],
                    ['title' => 'Подсыпка щебнем парковки и дороги (ежегодно)',     'owner' => 'А. Людоговский'],
                    ['title' => 'Подключение кондиционеров (единоразово)',          'owner' => 'А. Людоговский'],
                    ['title' => 'Замена внешних фильтров (2 раза в год)',           'owner' => 'А. Людоговский'],
                    ['title' => 'Подключение воды на улице — шланги (по сезону)',   'owner' => 'М. Жулидов'],
                ],
            ],
            [
                'id' => 'payments', 'title' => 'Платежи и снабжение', 'lead' => 'Сергей Шубин',
                'tasks' => [
                    ['title' => 'Заправка газгольдера газом (2 раза в год)',        'owner' => 'С. Шубин'],
                    ['title' => 'Оплата интернета (ежемесячно)',                   'owner' => 'С. Шубин'],
                    ['title' => 'Оплата электроэнергии (ежемесячно)',              'owner' => 'С. Шубин'],
                    ['title' => 'Закупка расходников — мыло, бумага и пр. (ежемесячно)', 'owner' => 'М. Людоговская'],
                ],
            ],
            [
                'id' => 'security', 'title' => 'Доступы и безопасность', 'lead' => 'Юрий Моисеенко',
                'tasks' => [
                    ['title' => 'Обеспечение бесперейбойной работы камер наблюдения',  'owner' => 'Ю. Моисеенко'],
                    ['title' => 'Обеспечение работы замков и ключниц',                 'owner' => 'Ю. Моисеенко'],
                    ['title' => 'Обеспечение работы датчиков безопасности',            'owner' => 'Ю. Моисеенко'],
                ],
            ],
            [
                'id' => 'info', 'title' => 'Информация и сервисы', 'lead' => 'Александр Бобков',
                'tasks' => [
                    ['title' => 'Обеспечение работы сервиса бронирования Терема',   'owner' => 'А. Бобков'],
                    ['title' => 'Обеспечение работы информационного портала ПС',    'owner' => 'А. Бобков'],
                    ['title' => 'Обеспечение работы приложения для жителей СК',      'owner' => 'А. Бобков'],
                    ['title' => 'Подготовка документов для работы ПС',              'owner' => 'А. Бобков'],
                    ['title' => 'Ведение и публикация протокола встреч ПС',         'owner' => 'А. Бобков'],
                ],
            ],
        ];
    }
}
