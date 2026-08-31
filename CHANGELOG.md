# Changelog

Все заметные изменения Folio документируются в этом файле.

Формат основан на [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/), версии следуют [Semantic Versioning](https://semver.org/lang/ru/).

## [Unreleased]

### Planned

- AI-конструктор промптов.
- Подпись и notarization сборок macOS.

## [0.2.0] — 2026-08-31

### Added

- Лента открытых документов с быстрым переключением и drag-and-drop сортировкой.
- Скрываемая полка с открытыми и недавними файлами.
- Поиск по истории документов и переход к файлу в Finder.
- Создание новых документов и одновременное открытие нескольких файлов.
- Восстановление активной вкладки, порядка, режима и несохранённых черновиков после перезапуска.
- Команды New, Reopen Last Closed, Save All, Next/Previous Document и Toggle Library.

### Changed

- Каждый документ теперь хранит собственный режим чтения/исходника и dirty-состояние.
- Закрытие одной вкладки больше не влияет на остальные открытые документы.

## [0.1.0] — 2026-08-31

### Added

- Режим чтения Markdown с редакционной типографикой.
- Редактор исходника на CodeMirror 6.
- Поддержка GFM, таблиц, task lists и подсветки кода.
- Открытие, сохранение и Save As для локальных документов.
- Структура документа, статистика и прогресс чтения.
- Светлая и тёмная темы.
- Нативные меню, горячие клавиши и ассоциации Markdown-файлов.
- Установочные сборки DMG и ZIP для Apple Silicon.

[Unreleased]: https://github.com/rustam-mamedov/folio/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/rustam-mamedov/folio/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/rustam-mamedov/folio/releases/tag/v0.1.0
