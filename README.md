<div align="center">
  <img src="./build/icon.png" width="128" height="128" alt="Folio icon" />
  <h1>Folio</h1>
  <p><strong>Красивый локальный Markdown reader и editor для macOS.</strong></p>
  <p>Отчёты, заметки и документация выглядят как настоящие документы — без визуального шума.</p>

  [![CI](https://github.com/rustam-mamedov/folio/actions/workflows/ci.yml/badge.svg)](https://github.com/rustam-mamedov/folio/actions/workflows/ci.yml)
  [![Release](https://img.shields.io/badge/release-v0.4.0-e15832)](https://github.com/rustam-mamedov/folio/releases/latest)
  ![Platform](https://img.shields.io/badge/platform-macOS-292b26)
  ![Architecture](https://img.shields.io/badge/architecture-Apple%20Silicon-292b26)
</div>

---

## Зачем нужен Folio

Markdown-файлы часто открываются как сырой текст, а большинство редакторов перегружены панелями и настройками. Folio предлагает два ясных состояния:

- **Чтение** — аккуратная редакционная вёрстка с выразительной типографикой.
- **Исходник** — быстрый Markdown-редактор с подсветкой синтаксиса и номерами строк.

Всё работает локально: содержимое документа не отправляется во внешние сервисы.

## Возможности

- GitHub Flavored Markdown: таблицы, task lists и зачёркивание;
- подсветка блоков кода с автоматическим определением языка;
- структура документа и навигация по заголовкам;
- вкладки с drag-and-drop сортировкой и независимыми dirty-состояниями;
- скрываемая полка открытых и недавних документов;
- восстановление вкладок, порядка и несохранённых черновиков после перезапуска;
- статистика слов, строк, символов и времени чтения;
- быстрый возврат в начало длинного документа;
- светлая и тёмная темы;
- открытие файлов через Finder и системный диалог;
- сохранение в исходный файл и защита несохранённых изменений;
- нативное меню macOS и собственная иконка приложения;
- ассоциации с `.md`, `.markdown`, `.mdown` и `.mkd`.

## Установка

1. Откройте [последний релиз](https://github.com/rustam-mamedov/folio/releases/latest).
2. Скачайте файл `Folio-0.4.0-arm64.dmg`.
3. Перенесите Folio в папку Applications.
4. Перейдите к любому Markdown-файлу и выберите **Open With → Folio**.

> Текущая сборка предназначена для Mac с Apple Silicon и пока не подписана Apple Developer ID. При первом запуске может потребоваться правый клик по приложению → **Open**.

## Горячие клавиши

| Действие | Комбинация |
|---|:---:|
| Открыть файл | `⌘O` |
| Новый документ | `⌘N` |
| Вернуть недавний файл | `⌘⇧T` |
| Сохранить | `⌘S` |
| Сохранить как | `⌘⇧S` |
| Сохранить все | `⌘⌥S` |
| Найти в документе | `⌘F` |
| Следующее/предыдущее совпадение | `⌘G` / `⌘⇧G` |
| Режим чтения | `⌘1` |
| Редактор исходника | `⌘2` |
| Следующая/предыдущая вкладка | `⌃Tab` / `⌃⇧Tab` |
| Показать полку документов | `⌘⇧L` |
| Показать структуру | `⌘⇧O` |

## Локальная разработка

Требования: macOS, Node.js 22+, npm 10+.

```bash
git clone git@github.com:rustam-mamedov/folio.git
cd folio
npm ci
npm run dev
```

Полезные команды:

```bash
npm run lint       # проверка исходников
npm run build:web  # production-сборка интерфейса
npm run build      # сборка Folio.app
npm run dist       # сборка DMG и ZIP
```

## Технологии

- Electron — системное окно, меню и работа с файлами;
- React + Vite — интерфейс приложения;
- CodeMirror 6 — редактор исходного Markdown;
- react-markdown + remark-gfm — безопасный рендеринг документов;
- electron-builder — упаковка приложения для macOS.

## Roadmap

- [x] Режимы чтения и редактирования
- [x] Открытие и сохранение локальных файлов
- [x] Светлая и тёмная темы
- [x] Вкладки и одновременная работа с несколькими файлами
- [ ] AI-конструктор промптов
- [ ] Подпись и notarization через Apple Developer ID

## Автор

**Rustam Mamedov** — [@rustam-mamedov](https://github.com/rustam-mamedov)

Проект является частным. Все права защищены.
