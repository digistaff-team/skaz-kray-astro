// Header + footer navigation.
// Updated 2026-12-10: archive Obraz, Pravila, FAQ, Dnevniki, Yarmarka, extra pages.
// Keep: Plan, Novichkam, News, Kopilka znanij, Contacts.

export const headerNav = [
  { title: 'Главная', url: '/' },
  {
    title: 'О нас', url: '/o-nas/',
    children: [
      { title: 'План поселения', url: '/o-nas/plan-poseleniya/' },
      { title: 'Новичкам', url: '/o-nas/novichkam/' },
    ],
  },
  { title: 'Новости', url: '/category/novosti/' },
  { title: 'Копилка знаний', url: '/category/stati/kopilka-znanij/' },
  { title: 'Контакты', url: '/kontakty/' },
];

export const footerNav = [
  { title: 'Главная', url: '/' },
  { title: 'О нас', url: '/o-nas/' },
  { title: 'Новости', url: '/category/novosti/' },
  { title: 'Копилка знаний', url: '/category/stati/kopilka-znanij/' },
  { title: 'Контакты', url: '/kontakty/' },
];

export const social = [
  { title: 'ВКонтакте', url: 'https://vk.com/skazkray' },
  { title: 'Telegram', url: 'https://t.me/skaz_kray' },
  { title: 'MAX', url: 'https://max.ru/channel_skazkray' },
];

export const site = {
  name: 'Сказочный Край',
  tagline: 'Поселение родовых поместий',
  copyright: '© 2013–2026 ПРП Сказочный Край',
};
