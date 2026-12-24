# Blue Velvet · Foundry VTT 14

Отдельные модули для [Fallout 2d20 Blue Velvet](https://github.com/EldarWolf/fallout-2d20-blue-velvet). Устанавливай их по ссылкам на манифесты через управление модулями Foundry. Включай нужные в настройках своего мира. Для обновлений используй обычную проверку обновлений Foundry.

| Модуль | Манифест | Когда нужен |
|---|---|---|
| Core | [bv-core.json](https://github.com/EldarWolf/blue-velvet-modules/releases/latest/download/bv-core.json) | Библиотека прав и команд для листов и каталога |
| Листы | [bv-sheets.json](https://github.com/EldarWolf/blue-velvet-modules/releases/latest/download/bv-sheets.json) | Персонаж, NPC, оружие и штатные броски через Core |
| Стрельбище | [bv-starter.json](https://github.com/EldarWolf/blue-velvet-modules/releases/latest/download/bv-starter.json) | Независимый пример для нового мира без материалов книг |
| Каталог | [bv-catalog.json](https://github.com/EldarWolf/blue-velvet-modules/releases/latest/download/bv-catalog.json) | Мост к локальному редактору мастера через Core |

## Первая проверка

1. Установи [систему](https://github.com/EldarWolf/fallout-2d20-blue-velvet/releases/latest/download/system.json), Core, Листы и Стрельбище. Создай мир и включи эти модули.
2. Создай персонажа. Перетащи на лист учебный карабин BV-01 и боеприпасы BV-P из сборника «Стрельбище». У персонажа будет 12 патронов.
3. Нажми Blue Velvet в заголовке стандартного листа. При включённом автоматическом учёте после подтверждённой атаки останется 11 патронов, после одного дополнительного кубика за скорострельность останется 10.
4. Меняй свои экземпляры в мире. При обновлении «Стрельбища» его учебный сборник заменяется.

## Каталог

Этот модуль открывает мастерское окно на вкладке сборников. Для соединения с редактором нужны локально запущенный редактор Blue Velvet, одноразовая ссылка и мир на том же компьютере. Для сверки нужен личный экспорт `bv-editor-preview`. Редактор, его исходная база и приватные сборники в этот репозиторий не входят. Для игры с листами этот модуль необязателен.

## Packages

Each folder is an independent package. Keep the four latest manifest assets together in each GitHub release. ZIPs contain one module each with `module.json` at the root. The sample pack is built from `bv-starter/sample.json`. Keep player data and custom compendiums out of these directories.

Maintained by [EldarWolf](https://github.com/EldarWolf). See [NOTICE.md](NOTICE.md) and [Oswald font license](bv-sheets/fonts/OFL.txt). The companion system is a fork of [Muttley/foundryvtt-fallout](https://github.com/Muttley/foundryvtt-fallout) by Paul Maskelyne, HappySteve, QckSilverDragon and contributors.
