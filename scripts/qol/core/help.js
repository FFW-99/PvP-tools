const L10n = require('pvp-tools/pvp/i18n');
const notify = require('pvp-tools/qol/core/logger').notify;
const interceptor = require('pvp-tools/qol/core/interceptor');

const helpData = {
	'features/trace': {
		cmd: 'trace',
		desc: L10n('[lightgrey]Finds a unit [in your team and not controlled by player/processor] and tries to possess it\n\n[accent]!trace <1/0?>[lightgrey] - on/off\n[accent]set <unitType>[lightgrey] - set specific unit type to search and possess\n[accent]find[lightgrey] - possess the highest-priority unit found [preset list in status]\n[accent]status[lightgrey] - show trace status\n\n[accent]Shortcuts:[lightgrey] !tr <1/0?> | !tr s <unit> | !tr f | !tr st', '[lightgrey]Ищет юнита [вашей команды, не управляемого игроком/процессором] и пытается вселиться в него\n\n[accent]!trace <1/0?>[lightgrey] - вкл/выкл\n[accent]set <unitType>[lightgrey] - задать тип юнита для поиска и захвата\n[accent]find[lightgrey] - вселиться в самого приоритетного найденного юнита [список приоритетов в status]\n[accent]status[lightgrey] - показать статус\n\n[accent]Сокращения:[lightgrey] !tr <1/0?> | !tr s <unit> | !tr f | !tr st'),
	},
	'features/ai': {
		cmd: 'ai',
		desc: L10n('[lightgrey]AI control for your unit\n\n[accent]!ai\nmining <items?> <1/0?>[lightgrey] - mine lowest core resources available on map [vanilla mineable only]\nwrite items separated by space to toggle them [status shows: green[ON] red[OFF] grey[NOT FOUND]]\n[accent]build <name? | -1> <1/0?>[lightgrey] - assist building/deconstructing; write part of nickname to help specific player [-1 to reset]\n[accent]lock <1/0?>[lightgrey] - lock position and mining target\n[accent]status[lightgrey] - show AI status\n\n[accent]Shortcuts:[lightgrey] !ai m <item?> <1/0?> | !ai b <name? | -1> <1/0?> | !ai l <1/0?> | !ai s', '[lightgrey]ИИ-управление вашим юнитом\n\n[accent]!ai\nmining <items?> <1/0?>[lightgrey] - добывать ресурсы карты, которых меньше всего в ядре [только добываемые в ваниле]\nперечислите предметы через пробел, чтобы переключить их [в status: green[ВКЛ] red[ВЫКЛ] grey[НЕ НАЙДЕНО]]\n[accent]build <name? | -1> <1/0?>[lightgrey] - помогать строить/разбирать; укажите часть ника, чтобы помогать конкретному игроку [-1 — сброс]\n[accent]lock <1/0?>[lightgrey] - зафиксировать позицию и цель добычи\n[accent]status[lightgrey] - показать статус ИИ\n\n[accent]Сокращения:[lightgrey] !ai m <item?> <1/0?> | !ai b <name? | -1> <1/0?> | !ai l <1/0?> | !ai s'),
	},
	'features/mining': {
		cmd: 'mining',
		desc: L10n('[lightgrey]Mining control for mono/poly/pulsar/quasar/mega\n\n[accent]!mining ui[lightgrey] - opens visual settings UI\n[accent]!mining <units/items> <1/0?>[lightgrey] - toggle units/items [ON/OFF], multiple allowed\n[accent]set <sec>[lightgrey] - enable mining algorithm (repeats every <sec> sec)\n[accent]stop[lightgrey] - stop mining algorithm\n[accent]save[lightgrey] - saves current settings as default\n[accent]free <val%>[lightgrey] - sets % of units that can be taken from mining by rts by any player\n[accent]ignore <unit> <items.../clear> <1/0?>[lightgrey] - toggle items for specific unit type\n\n[accent]Shortcuts:[lightgrey] !m ui | !m <units/items?> <1/0?> | !m s <sec> | !m stop | !m save | !m f <val%> | !m ig <unit> <items.../clear>', '[lightgrey]Управление добычей mono/poly/pulsar/quasar/mega\n\n[accent]!mining ui[lightgrey] - открыть окно настроек\n[accent]!mining <units/items> <1/0?>[lightgrey] - переключить юнитов/предметы [ВКЛ/ВЫКЛ], можно несколько\n[accent]set <sec>[lightgrey] - включить алгоритм добычи (повторяется каждые <sec> сек)\n[accent]stop[lightgrey] - остановить алгоритм добычи\n[accent]save[lightgrey] - сохранить настройки по умолчанию\n[accent]free <val%>[lightgrey] - % юнитов, которых любой игрок может забрать с добычи через RTS\n[accent]ignore <unit> <items.../clear> <1/0?>[lightgrey] - переключить предметы для типа юнита\n\n[accent]Сокращения:[lightgrey] !m ui | !m <units/items?> <1/0?> | !m s <sec> | !m stop | !m save | !m f <val%> | !m ig <unit> <items.../clear>'),
	},
	'features/playermine': {
		cmd: 'mine',
		desc: L10n('[lightgrey]Player Auto-Mine (automated player copper/lead mining with dynamic balance when core resources are low)\n\n[accent]!mine <1/0?>[lightgrey] - toggle player auto-mine\n[accent]!mine <s/settings>[lightgrey] - open auto-mine threshold configuration UI', '[lightgrey]Автодобыча игрока (сам копает медь/свинец с динамическим балансом, когда в ядре мало ресурсов)\n\n[accent]!mine <1/0?>[lightgrey] - вкл/выкл автодобычу\n[accent]!mine <s/settings>[lightgrey] - настройка порогов автодобычи'),
	},
	'features/select': {
		cmd: 'select',
		desc: L10n('[lightgrey]Select Units\n\n[accent]!select <units...>[lightgrey] - Enables RTS control and selects all specified units on the map belonging to your team\nExample: !select poly mega', '[lightgrey]Выбор юнитов\n\n[accent]!select <units...>[lightgrey] - включает режим RTS и выделяет на карте всех указанных юнитов вашей команды\nПример: !select poly mega'),
	},
	'features/assist': {
		cmd: 'assist',
		desc: L10n('[lightgrey]Builder mode (units will only build your blueprints)\n\n[accent]!assist <1/0?>[lightgrey] - on/off\n[accent]!assist <unit> <1/0?>[lightgrey] - toggle specific unit\n[accent]!assist max <unit> <val>[lightgrey] - set max units to use\n[accent]!assist range <val>[lightgrey] - set search radius (in blocks)\n[accent]!assist status[lightgrey] - show settings\n[accent]!assist save[lightgrey] - saves current settings as default\n\n[accent]Shortcuts:[lightgrey] !as <1/0?> | !as <unit> <1/0?> | !as m <unit> <val> | !as r <val> | !as s | !as save', '[lightgrey]Режим строителей (юниты строят только ваши чертежи)\n\n[accent]!assist <1/0?>[lightgrey] - вкл/выкл\n[accent]!assist <unit> <1/0?>[lightgrey] - переключить конкретного юнита\n[accent]!assist max <unit> <val>[lightgrey] - макс. число юнитов\n[accent]!assist range <val>[lightgrey] - радиус поиска (в блоках)\n[accent]!assist status[lightgrey] - показать настройки\n[accent]!assist save[lightgrey] - сохранить настройки по умолчанию\n\n[accent]Сокращения:[lightgrey] !as <1/0?> | !as <unit> <1/0?> | !as m <unit> <val> | !as r <val> | !as s | !as save'),
	},
	'features/lookat': {
		cmd: 'lookat',
		desc: L10n('[accent]!lookat <x> <y>[lightgrey] - move camera to coordinates\n[accent]!lookat last <n?>[lightgrey] - use one of last 9 found coordinates from chat history\n\n[accent]Shortcuts:[lightgrey] !la <x> <y> | !ls l <n?>', '[accent]!lookat <x> <y>[lightgrey] - переместить камеру к координатам\n[accent]!lookat last <n?>[lightgrey] - одна из последних 9 координат, найденных в истории чата\n\n[accent]Сокращения:[lightgrey] !la <x> <y> | !ls l <n?>'),
	},
	'features/cghost': {
		cmd: 'cghost',
		desc: L10n('[accent]!cghost[lightgrey] - clear ghost blocks in enemy turret range', '[accent]!cghost[lightgrey] - убрать призраки блоков в радиусе вражеских турелей'),
	},
	'features/hp': {
		cmd: 'hp',
		desc: L10n('[accent]!hp <name?> <1/0?>[lightgrey] - toggle HP/shield/DPS display of last shot unit; nickname sets priority target', '[accent]!hp <name?> <1/0?>[lightgrey] - показ HP/щита/DPS последнего обстрелянного юнита; ник задаёт приоритетную цель'),
	},
	'features/autograb': {
		cmd: 'grab',
		desc: L10n('[lightgrey]Auto-grab <item> from blocks in unit range\n\n[accent]!grab <1/0?>[lightgrey] - on/off\n[accent]!grab <item>[lightgrey] - set item to grab [auto-enables]\n[accent]!grab min <val>[lightgrey] - minimum amount to grab\n[accent]!grab status[lightgrey] - grab status\n[accent]!grab effects <1/0?>[lightgrey] - on/off blocks effect display\n\n[accent]Shortcuts:[lightgrey] !gr <item> | !gr <1/0?> | !gr min <val> | !gr s | !gr e', '[lightgrey]Автосбор <item> из блоков в радиусе юнита\n\n[accent]!grab <1/0?>[lightgrey] - вкл/выкл\n[accent]!grab <item>[lightgrey] - выбрать предмет [включает автоматически]\n[accent]!grab min <val>[lightgrey] - минимальное количество для сбора\n[accent]!grab status[lightgrey] - статус сбора\n[accent]!grab effects <1/0?>[lightgrey] - вкл/выкл эффект на блоках\n\n[accent]Сокращения:[lightgrey] !gr <item> | !gr <1/0?> | !gr min <val> | !gr s | !gr e'),
	},
	'features/trange': {
		cmd: 'trange',
		desc: L10n('[accent]!trange <1/0?>[lightgrey] - toggle nearby enemy turret range display blue[AIR] brown[GROUND] purple[BOTH] (uses FPS)', '[accent]!trange <1/0?>[lightgrey] - радиусы ближайших вражеских турелей: синий[ВОЗДУХ] коричневый[ЗЕМЛЯ] фиолетовый[ОБА] (расходует FPS)'),
	},
	'features/urange': {
		cmd: 'urange',
		desc: L10n('[accent]!urange <1/0?>[lightgrey] - toggle nearby enemy unit range display blue[AIR] brown[GROUND] purple[BOTH] (uses FPS)', '[accent]!urange <1/0?>[lightgrey] - радиусы ближайших вражеских юнитов: синий[ВОЗДУХ] коричневый[ЗЕМЛЯ] фиолетовый[ОБА] (расходует FPS)'),
	},
	'features/mlog': {
		cmd: 'mlog',
		desc: L10n('[lightgrey]Mlog inserter\n\n[accent]!mlog <filename>[lightgrey] - insert /qol/mlog/<filename>.txt into any empty processor\n[accent]!mlog <filename> set[lightgrey] - select processor manually by shooting it\n[accent]!mlog list[lightgrey] - see aviable mlog codes\n[accent]!mlog remove <filename>[lightgrey] - removes .txt file', '[lightgrey]Вставка Mlog\n\n[accent]!mlog <filename>[lightgrey] - вставить /qol/mlog/<filename>.txt в любой пустой процессор\n[accent]!mlog <filename> set[lightgrey] - выбрать процессор вручную выстрелом по нему\n[accent]!mlog list[lightgrey] - список доступных кодов mlog\n[accent]!mlog remove <filename>[lightgrey] - удалить файл .txt'),
	},
	'features/detector': {
		cmd: 'detector',
		desc: L10n('[accent]!detector <regexName>[lightgrey] - remove all code-like processors [regexs & config: !mlog/attem.json]\n[accent]!detector log[lightgrey] - shows last coords of all removed codes\n\n[accent]Shortcuts:[lightgrey] !dt <name> | !dt log', '[accent]!detector <regexName>[lightgrey] - удалить все процессоры с похожим кодом [regex и настройки: !mlog/attem.json]\n[accent]!detector log[lightgrey] - последние координаты всех удалённых кодов\n\n[accent]Сокращения:[lightgrey] !dt <name> | !dt log'),
	},
	'features/autofill': {
		cmd: 'autofill',
		desc: L10n('[accent]!autofill <1/0?>[lightgrey] - toggle autofill turrets, factories, reconstructors, and projectors\n[accent]!autofill <s/settings>[lightgrey] - open autofill priority & visual configuration GUI\n\n[accent]Shortcuts:[lightgrey] !af <1/0?> | !af s', '[accent]!autofill <1/0?>[lightgrey] - автозаполнение турелей, фабрик, реконструкторов и проекторов\n[accent]!autofill <s/settings>[lightgrey] - окно приоритетов и визуальной настройки\n\n[accent]Сокращения:[lightgrey] !af <1/0?> | !af s'),
	},
	'ui/render': {
		cmd: 'render',
		desc: L10n('[accent]!render <unit|block|bullet|layer> <1/0?>[lightgrey] - off/on some render things', '[accent]!render <unit|block|bullet|layer> <1/0?>[lightgrey] - выкл/вкл отрисовку некоторых объектов'),
	},
	'ui/table': {
		cmd: 'table',
		desc: L10n('[lightgrey]Schematic table\n\n[accent]!table <1/0?>[lightgrey] - on/off\n[accent]!table settings[lightgrey] (or !table s) - opens the settings window: rows, columns, button size (slider + type-in box), pages, reset\n[accent]!table page <n>[lightgrey] - switch to page n\n[accent]!table addpage[lightgrey] - add an empty page and switch to it\n[accent]!table restorepage[lightgrey] - bring back the last deleted page\nLMB on a page tab switches the page; RMB on a tab deletes it. A page with schematics asks for confirmation, empty pages are removed at once.', '[lightgrey]Таблица схем\n\n[accent]!table <1/0?>[lightgrey] - вкл/выкл\n[accent]!table settings[lightgrey] (или !table s) - окно настроек: строки, столбцы, размер кнопок (ползунок + поле ввода), страницы, сброс\n[accent]!table page <n>[lightgrey] - перейти на страницу n\n[accent]!table addpage[lightgrey] - добавить пустую страницу и перейти на неё\n[accent]!table restorepage[lightgrey] - вернуть последнюю удалённую страницу\nЛКМ по вкладке переключает страницу, ПКМ удаляет. Для страницы со схемами будет подтверждение, пустые удаляются сразу.'),
	},
	'features/logger': {
		cmd: 'log',
		desc: L10n("Logs all player (in your team) actions in the UI & .txt\n\n[accent]!log <1/0?>[lightgrey] - on/off\n[accent]!log <name?>[lightgrey] - shows all players' actions (or by name)\n[accent]!log show <name?>[lightgrey] - shows all logs on the map (or of one player), may cause FPS drops\n[accent]!log revert <name>[lightgrey] - adds all destroyed buildings (by <name>) to your build plan\n[accent]!log status[lightgrey] - logger status\n[accent]!log chat[lightgrey] - chat logs (join/leave/ingame name change)\n[accent]!log save [path?][lightgrey] - saves logs as a separate .txt file (optional custom path)\n[accent]!log path [path/reset?][lightgrey] - view or set custom directory/file path for saves", 'Записывает все действия игроков (вашей команды) в интерфейсе и .txt\n\n[accent]!log <1/0?>[lightgrey] - вкл/выкл\n[accent]!log <name?>[lightgrey] - действия всех игроков (или по нику)\n[accent]!log show <name?>[lightgrey] - все логи на карте (или одного игрока), может просаживать FPS\n[accent]!log revert <name>[lightgrey] - добавить все уничтоженные (игроком <name>) постройки в ваш план стройки\n[accent]!log status[lightgrey] - статус логгера\n[accent]!log chat[lightgrey] - логи чата (вход/выход/смена ника в игре)\n[accent]!log save [path?][lightgrey] - сохранить логи в отдельный .txt (можно указать путь)\n[accent]!log path [path/reset?][lightgrey] - посмотреть или задать свою папку/путь для сохранений'),
	},
	'features/here': {
		cmd: 'here',
		desc: L10n('[accent]!here <text?>[lightgrey] - send camera coordinates to global chat (optional text allowed)\n[accent]!herec <text?>[lightgrey] - send cursor coordinates to global chat (optional text allowed)', '[accent]!here <text?>[lightgrey] - отправить координаты камеры в общий чат (можно с текстом)\n[accent]!herec <text?>[lightgrey] - отправить координаты курсора в общий чат (можно с текстом)'),
	},
	'features/server': {
		cmd: 'server',
		desc: L10n('[lightgrey]Server manager\n\n[accent]!server[lightgrey] - opens UI to manage and connect to servers', '[lightgrey]Менеджер серверов\n\n[accent]!server[lightgrey] - окно управления серверами и подключения'),
	},
	'features/mute': {
		cmd: 'mute',
		desc: L10n('[lightgrey]Local chat mute for specific players\n\n[accent]!mute\nlist[lightgrey] - show all muted players\n[accent]add <name>[lightgrey] - mute exact player name\n[accent]addp <name>[lightgrey] - mute any player containing this name (partial)\n[accent]remove <name>[lightgrey] - unmute player\n\n[accent]Shortcuts:[lightgrey] !mute rem <name>', '[lightgrey]Локальный мут чата для отдельных игроков\n\n[accent]!mute\nlist[lightgrey] - список замученных\n[accent]add <name>[lightgrey] - замутить по точному нику\n[accent]addp <name>[lightgrey] - замутить всех, чей ник содержит это (частичное совпадение)\n[accent]remove <name>[lightgrey] - размутить игрока\n\n[accent]Сокращения:[lightgrey] !mute rem <name>'),
	},
	'features/map': { cmd: 'map', desc: L10n('[lightgrey]Shows current map stats', '[lightgrey]Показывает статистику текущей карты') },
	'core/bind': { cmd: 'bind', desc: L10n('[lightgrey]Keybinding for PC users', '[lightgrey]Горячие клавиши для игроков на ПК') },
	'features/track': {
		cmd: 'track',
		desc: L10n("[lightgrey]Shows cursor and RTS control of players and unit factory's set path\n\n[accent]!track <name?>[lightgrey] - all players / selected by name\n[accent]!track <rts/rec>[lightgrey] - on/off displays of player rts/reconstructor rally\n[accent]!track <notify/n> <1/0?>[lightgrey] - toggle chat alerts for RTS and Rally moves", '[lightgrey]Показывает курсор и RTS-приказы игроков и заданный путь фабрик юнитов\n\n[accent]!track <name?>[lightgrey] - все игроки / выбранный по нику\n[accent]!track <rts/rec>[lightgrey] - вкл/выкл показ RTS игроков / точек сбора реконструкторов\n[accent]!track <notify/n> <1/0?>[lightgrey] - оповещения в чате о RTS-приказах и точках сбора'),
	},
	'features/wave': {
		cmd: 'wave',
		desc: L10n('[lightgrey]Skip waves, bypassing the waitEnemies map rule\n\n[accent]!wave <num?>[lightgrey] - skip 1 or N waves (call again to cancel)\n[accent]!wave status[lightgrey] - show wave info and current rules\n\n[lightgrey]Requires admin or host on servers.', '[lightgrey]Пропуск волн в обход правила карты waitEnemies\n\n[accent]!wave <num?>[lightgrey] - пропустить 1 или N волн (повторный вызов отменяет)\n[accent]!wave status[lightgrey] - информация о волне и текущие правила\n\n[lightgrey]На серверах нужны права админа или хоста.'),
	},
	'features/path': {
		cmd: 'path',
		desc: L10n('[lightgrey]Smart Pathfinding for Conveyors, Ducts & Pipes\n\nAutomatically calculates and routes your build line in real time around obstacles, terrain, and buildings. Inserts junctions when crossing perpendicular tracks and bridges to jump over obstacles.\n\n[accent]!path <1/0?>[lightgrey] - toggle smart pathfinding\n[accent]!path bridge <1/0?>[lightgrey] - toggle bridge jumps\n[accent]!path junction <1/0?>[lightgrey] - toggle junction crossings', '[lightgrey]Умный поиск пути для конвейеров, каналов и труб\n\nНа лету рассчитывает и прокладывает линию стройки в обход препятствий, рельефа и построек. Ставит перекрёстки при пересечении перпендикулярных линий и мосты, чтобы перепрыгивать препятствия.\n\n[accent]!path <1/0?>[lightgrey] - вкл/выкл умный поиск пути\n[accent]!path bridge <1/0?>[lightgrey] - вкл/выкл мосты\n[accent]!path junction <1/0?>[lightgrey] - вкл/выкл перекрёстки'),
	},
	'features/aimbot': {
		cmd: 'aim',
		desc: L10n('[lightgrey]Aimbot - auto aims and shoots at enemies\n\n[accent]!aim[lightgrey] - opens settings UI\n\nPer-preset options: attack units/blocks, heal blocks, predict fire, predict tiles, constant fire, disable shoot on reload, priority (Nearest/Farthest/Min-Max HP), type order (units/blocks/heal), target filter (Default/Ground/Air/etc)\n\nIgnored targets: set as CSV in the settings dialog (missiles, world processors, etc)\n\nTap a unit/block to lock it as priority target. Tap empty space to release.\n\nMay contains bugs with some units/weapons.', '[lightgrey]Аимбот - сам целится и стреляет по врагам\n\n[accent]!aim[lightgrey] - открыть настройки\n\nПараметры каждого пресета: атаковать юнитов/блоки, лечить блоки, упреждение, предсказывать клетки, постоянный огонь, не стрелять во время перезарядки, приоритет (ближайший/дальний/мин-макс HP), порядок типов (юниты/блоки/лечение), фильтр целей (по умолчанию/земля/воздух и т. д.)\n\nИгнорируемые цели: список CSV в окне настроек (ракеты, мировые процессоры и т. п.)\n\nНажмите на юнита/блок, чтобы сделать его приоритетной целью. Нажмите на пустое место, чтобы отпустить.\n\nС некоторыми юнитами/оружием возможны баги.'),
	},
	'features/omnirot': {
		cmd: 'omnirot',
		desc: L10n('[lightgrey]Fast rotation and omni-directional movement for all units', '[lightgrey]Быстрый поворот и движение в любую сторону для всех юнитов'),
	},
	'core/users': {
		cmd: 'users',
		desc: L10n('[lightgrey]Detects other QoL Control users on the server\n\nDetection is passive and automatic, no action needed. You get a notification when a new mod user is found.\n\n[accent]!users[lightgrey] | [accent]!user[lightgrey] - list all currently detected QoL users on server', '[lightgrey]Находит других пользователей QoL Control на сервере\n\nОпределение пассивное и автоматическое, ничего делать не нужно. Когда найден новый пользователь мода, придёт уведомление.\n\n[accent]!users[lightgrey] | [accent]!user[lightgrey] - список всех найденных пользователей QoL на сервере'),
	},
	'ui/core': {
		cmd: 'core',
		desc: L10n('[lightgrey]Shows core resources of teams on map\n\n[accent]!core <#team>[lightgrey] - toggles core resources display of team #id or name\n[accent]!core all[lightgrey] - toggles core resource panels for ALL teams with active cores on the map\n[accent]!core clear[lightgrey] - closes/clears all open core resource panels (alias: !core close)', '[lightgrey]Показывает ресурсы ядер команд на карте\n\n[accent]!core <#team>[lightgrey] - показ ресурсов ядра команды по #id или названию\n[accent]!core all[lightgrey] - панели ресурсов ВСЕХ команд с активными ядрами на карте\n[accent]!core clear[lightgrey] - закрыть все открытые панели (также: !core close)'),
	},
	'ui/map': {
		cmd: 'cmap',
		desc: L10n('[lightgrey]Custom map with some features\n[accent]!cmap[lightgrey] - settings\n\nOptions: Enable Minimap, Unit Outlines, Sort Units by HP (disable on low-end devices), Player Display (Icon/Name), Map Size, Unit Size', '[lightgrey]Своя карта с доп. функциями\n[accent]!cmap[lightgrey] - настройки\n\nОпции: включить мини-карту, контуры юнитов, сортировка юнитов по HP (отключите на слабых устройствах), показ игроков (значок/ник), размер карты, размер юнитов'),
	},
	'ui/cbinds': {
		cmd: 'cbinds',
		desc: L10n('[lightgrey]Custom Screen Binds\nCreate draggable on-screen buttons with custom sizes, icons, and commands.\n\n[accent]!cbinds[lightgrey] - opens settings UI to create/edit custom buttons\n[accent]Shortcuts:[lightgrey] !cbind\n\n[lightgrey]Drag buttons with the [accent]right mouse button[lightgrey] (finger drag on touch devices).', '[lightgrey]Свои экранные кнопки\nСоздавайте перетаскиваемые кнопки со своим размером, значком и командой.\n\n[accent]!cbinds[lightgrey] - окно создания и изменения кнопок\n[accent]Сокращения:[lightgrey] !cbind\n\n[lightgrey]Перетаскивайте кнопки [accent]правой кнопкой мыши[lightgrey] (на сенсорных — пальцем).'),
	},
	'ui/units': {
		cmd: 'units',
		desc: L10n('[lightgrey]Team Units HUD\nDisplays unit icons and counts for all teams on the map.\n\n[accent]Controls:[lightgrey]\n• [accent]Hover[lightgrey]: Draw lines to all units of that type on map\n• [accent]Click (Enemy)[lightgrey]: Focus camera on nearest unit (cycles on click)\n• [accent]Click (Friendly)[lightgrey]: Select all in RTS command mode\n• [accent]Double-Click (Friendly)[lightgrey]: Possess nearest friendly unit\n• [accent]Right-Click[lightgrey]: Select in RTS\n\n[accent]Commands:[lightgrey]\n[accent]!units <1/0?>[lightgrey] - toggle HUD on/off\n[accent]!units settings[lightgrey] - open settings & unit blacklist dialog (alias: !units s)', '[lightgrey]HUD юнитов команд\nПоказывает значки и количество юнитов всех команд на карте.\n\n[accent]Управление:[lightgrey]\n• [accent]Наведение[lightgrey]: линии ко всем юнитам этого типа на карте\n• [accent]Клик (враг)[lightgrey]: камера на ближайшего юнита (по кликам перебирает)\n• [accent]Клик (свой)[lightgrey]: выделить всех в режиме командования RTS\n• [accent]Двойной клик (свой)[lightgrey]: вселиться в ближайшего своего юнита\n• [accent]Правый клик[lightgrey]: выделить в RTS\n\n[accent]Команды:[lightgrey]\n[accent]!units <1/0?>[lightgrey] - вкл/выкл HUD\n[accent]!units settings[lightgrey] - настройки и чёрный список юнитов (также: !units s)'),
	},
	'core/colors': {
		cmd: 'colors',
		desc: L10n('[accent]!colors [lightgrey] - customise your mindustry colors from Pal.java', '[accent]!colors [lightgrey] - настройка цветов Mindustry из Pal.java'),
	},
};

interceptor.add('qol', (args) => {
	let activeModules = global.qolActiveModules || [];
	let subcmd = args[1];

	if (subcmd === 'features') {
		notify(
			L10n("[lightgrey]Camera lock button\nbuild pause button\nquick chat button\nHeavy optimisation\nno Zoom limit", '[lightgrey]Кнопка блокировки камеры\nкнопка паузы стройки\nкнопка быстрого чата\nСильная оптимизация\nбез ограничения зума')
		);
		return;
	}

	if (subcmd === 'status' || subcmd === 'st') {
		const toggleableFeatures = [
			{ key: 'qol-assist-enabled', def: false, msg: L10n('[lightgrey]Assist [green]ON', '[lightgrey]Помощь в стройке [green]ВКЛ') },
			{ key: 'qol-track-enabled', def: false, msg: L10n('[lightgray]Tracking [green]ON', '[lightgray]Отслеживание [green]ВКЛ') },
			{ key: 'qol-logger-enabled', def: false, msg: L10n('[lightgrey]Logger [green]ON', '[lightgrey]Логгер [green]ВКЛ') },
			{ key: 'qol-playermine-enabled', def: false, msg: L10n('[lightgray]Player Auto-Mine:[] [green]ON[]', '[lightgray]Автодобыча игрока:[] [green]ВКЛ[]') },
			{ key: 'qol-autofill-enabled', def: false, msg: L10n('[lightgrey]Autofill [green]ON', '[lightgrey]Автозаполнение [green]ВКЛ') },
			{ key: 'qol-grab-active', def: false, msg: L10n('[lightgrey]Grab [green]ON', '[lightgrey]Автосбор [green]ВКЛ') },
			{ key: 'qol-aim-active', def: false, msg: L10n('[lightgrey]Aimbot [green]ON', '[lightgrey]Аимбот [green]ВКЛ') },
			{ key: 'qol-trange-enabled', def: false, msg: L10n('[lightgrey]Turret Ranges [green]ON', '[lightgrey]Радиусы турелей [green]ВКЛ') },
			{ key: 'qol-urange-enabled', def: false, msg: L10n('[lightgrey]Enemy Unit Ranges [green]ON', '[lightgrey]Радиусы вражеских юнитов [green]ВКЛ') },
			{ key: 'qol-hp-enabled', def: true, msg: L10n('[lightgrey]HP Display [green]ON', '[lightgrey]Отображение урона/HP [green]ВКЛ') }
		];
		let any = false;
		toggleableFeatures.forEach((t) => {
			if (Core.settings.getBool(t.key, t.def)) {
				notify(t.msg);
				any = true;
			}
		});
		if (!any) notify(L10n('[lightgray]No active toggles', '[lightgray]Нет активных функций'));
		return;
	}

	let found = false;
	for (let mod of activeModules) {
		if (helpData[mod] && helpData[mod].cmd === subcmd) {
			notify(helpData[mod].desc);
			found = true;
			break;
		}
	}

	if (!found) {
		let availableCmds = [];
		for (let mod of activeModules) {
			if (helpData[mod]) {
				availableCmds.push('[lightgrey]' + helpData[mod].cmd);
			}
		}
		if (activeModules.includes('features/lookat'))
			availableCmds.push('[lightgrey]here');

		let cmdsStr = availableCmds.join('[accent] | ');
		notify(
			L10n('[accent]!qol <cmd>[lightgrey] - command info\n\n[accent]Available commands[lightgrey]\n', '[accent]!qol <cmd>[lightgrey] - справка по команде\n\n[accent]Доступные команды[lightgrey]\n') +
				cmdsStr +
				L10n('\n\n[accent]features\n\nyou may read more detailed commands information on github mod page (dont forget a star)\n\n[all commands use ! or ? prefix]', '\n\n[accent]features\n\nболее подробное описание команд есть на странице мода на GitHub (не забудьте поставить звезду)\n\n[все команды начинаются с ! или ?]')
		);
	}
});
