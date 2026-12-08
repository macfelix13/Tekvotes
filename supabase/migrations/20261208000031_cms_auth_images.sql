alter table public.platform_cms_settings
  add column if not exists auth_login_image_url text not null default '/images/hero-awards.jpg',
  add column if not exists auth_signup_image_url text not null default '/images/brand/10_TekVotes_B2B_Organizer_Pitch_Flyer.jpg';

update public.platform_cms_settings
set
  auth_login_image_url = coalesce(nullif(auth_login_image_url, ''), '/images/hero-awards.jpg'),
  auth_signup_image_url = coalesce(nullif(auth_signup_image_url, ''), '/images/brand/10_TekVotes_B2B_Organizer_Pitch_Flyer.jpg')
where id = 1;
