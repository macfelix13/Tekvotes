-- TekVotes Phase 25: Multi-Slide Hero Carousel & Rotating Highlight Words in Platform CMS

alter table public.platform_cms_settings
  add column if not exists hero_highlight_words text[] not null default array[
    'Champions',
    'Winners',
    'Icons',
    'Royalty',
    'Headliners'
  ],
  add column if not exists hero_slide_urls text[] not null default array[
    '/images/hero-voter.jpg',
    '/images/hero-pageant.jpg',
    '/images/hero-awards.jpg',
    '/images/hero-tickets.jpg'
  ];
