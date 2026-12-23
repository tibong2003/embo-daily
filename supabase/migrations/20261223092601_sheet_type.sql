-- Thêm loại "sheet" (mục Bảng tính). Phải chạy trước khi phát hành app có mục này.
alter table public.records drop constraint records_type_check;
alter table public.records add constraint records_type_check check (type in ('task', 'project', 'habit', 'log', 'sheet', 'settings'));
