import frenchMessages from './fr.js';
import { CORNER_SETUPS, EDGE_SETUPS } from '../data/blind3x3Data.js';

const messages = Object.fromEntries(
  Object.keys(frenchMessages).map(key => [key, ''])
);

Object.assign(messages, {
  'english.title': 'English version',
  'english.description': 'Guides and tools are available in English.',
  'english.back': 'Continue in French',
  'app.home.eyebrow': 'Interactive 3D cube simulator',
  'app.home.title': 'Cube Studio',
  'app.home.description': 'Practise speedcubing, review solving methods, and explore algorithms in 3D.',
  'app.home.play.title': 'Play',
  'app.home.play.description': 'Cube simulators from 2×2 to 5×5',
  'app.home.learn.title': 'Solving methods',
  'app.home.learn.description': 'Guides for 2×2 to 5×5 cubes, CFOP, Ortega, and Yau',
  'app.home.settings.title': 'Settings',
  'app.home.settings.description': 'Display, colours, and controls',
  'settings.title': 'Cube settings',
  'settings.eyebrow': 'Customisation',
  'settings.subtitle': 'Adjust colours, visual style, turn speeds, and sound effects for your cube.',
  'settings.reset': 'Reset defaults',
  'settings.testTurn': 'Test speed',
  'settings.previewCaption': 'These settings apply to Play, Training, and 3D demonstration modes.',
  'settings.visual.title': 'Cube appearance',
  'settings.visual.desc': 'Choose between modern Stickerless, classic Stickered, or core-hidden display.',
  'settings.visual.stickerless': 'Stickerless',
  'settings.visual.stickered': 'Stickered',
  'settings.visual.solid': 'Classic',
  'settings.visual.hollow': 'Core hidden',
  'settings.scale.label': 'Cube size',
  'settings.speed.label': 'Turn speed',
  'settings.speed.slow': 'Slow',
  'settings.speed.normal': 'Normal (5.5)',
  'settings.speed.fast': 'Fast',
  'settings.cameraSpeed.label': 'Camera rotation speed',
  'settings.audio.title': 'Sound effects',
  'settings.audio.desc': 'Enable or disable move sounds, timer signals, and completion sounds.',
  'settings.audio.enabled': 'Enabled',
  'settings.audio.disabled': 'Mute',
  'settings.audio.volume': 'Sound volume',
  'settings.audio.test': 'Test sound',
  'settings.colors.title': 'Cube colours',
  'settings.colors.desc': 'Choose a palette or set the colour of each face.',
  'settings.preset.wca': 'WCA standard',
  'settings.preset.pastel': 'Pastel',
  'settings.preset.neon': 'Neon',
  'settings.face.up': 'Up (U)',
  'settings.face.down': 'Down (D)',
  'settings.face.front': 'Front (F)',
  'settings.face.back': 'Back (B)',
  'settings.face.right': 'Right (R)',
  'settings.face.left': 'Left (L)',
  'app.play.eyebrow': '3D simulator',
  'app.play.title': 'Choose a cube',
  'app.play.description': 'Choose a size and start a timed or untimed solve.',
  'app.play.2x2.title': "Rubik's Cube 2×2",
  'app.play.2x2.description': 'Compact format for speedsolving',
  'app.play.3x3.title': "Rubik's Cube 3×3",
  'app.play.3x3.description': 'The standard WCA competition format',
  'app.play.4x4.title': "Rubik's Cube 4×4",
  'app.play.4x4.description': 'Movable centres and parity cases',
  'app.play.5x5.title': "Rubik's Cube 5×5",
  'app.play.5x5.description': 'Reduction method and parity cases',
  'app.play.smartCube.title': 'Smart Cube',
  'app.play.smartCube.description': 'Bluetooth connection and 3D move tracking',
  'app.play.smartCube.chip': 'Smart Cube',
  'app.play.smartCube.back': 'Puzzles',
  'app.play.smartCube.subtitle': 'Bluetooth sync and speed timer',
  'smartCube.eyebrow': 'Connected Smart Cube',
  'smartCube.title': 'Smart Cube',
  'smartCube.description': 'Connect a compatible cube over Bluetooth, follow its moves in 3D, and review solve statistics.',
  'smartCube.unsupported.title': 'Web Bluetooth unavailable',
  'smartCube.unsupported.desc': 'This browser does not support Web Bluetooth. Use Chrome, Edge, or Opera on desktop or Android.',
  'smartCube.bluetoothUnavailableTitle': 'Web Bluetooth is not supported',
  'smartCube.bluetoothUnavailableDesc': 'This browser does not support Web Bluetooth. Use Chrome, Edge, Brave, or Opera on desktop, or Bluefy on iOS.',
  'smartCube.status.label': 'Status',
  'smartCube.status.disconnected': 'Disconnected',
  'smartCube.status.connecting': 'Connecting',
  'smartCube.status.connected': 'Connected',
  'smartCube.status.error': 'Connection error',
  'smartCube.connect': 'Connect cube',
  'smartCube.disconnect': 'Disconnect',
  'smartCube.connecting': 'Searching for cube',
  'smartCube.battery': 'Battery',
  'smartCube.recalibrateGyro': 'Recenter gyroscope',
  'smartCube.resetFacelets': 'Reset cube state',
  'smartCube.back': 'Back to menu',
  'smartCube.action.connect': 'Connect cube',
  'smartCube.action.connecting': 'Connecting',
  'smartCube.action.disconnect': 'Disconnect',
  'smartCube.action.newScramble': 'New scramble',
  'smartCube.action.scramble': 'Scramble',
  'smartCube.action.inspect': 'Inspect',
  'smartCube.action.recalibrate': 'Recenter 3D view',
  'smartCube.action.recalibrateShort': 'Recenter',
  'smartCube.action.reset': 'Reset',
  'smartCube.action.copySequence': 'Copy sequence',
  'smartCube.action.sequenceCopied': 'Sequence copied',
  'smartCube.action.clearTape': 'Clear',
  'smartCube.telemetry.gyroToggle': 'Gyroscope',
  'smartCube.telemetry.gyroActive': 'Active',
  'smartCube.telemetry.gyroInactive': 'Inactive',
  'smartCube.telemetry.scramble': 'Scramble',
  'smartCube.scramble.generating': 'Generating scramble…',
  'smartCube.scramble.generationError': 'Unable to generate the scramble. Please try again.',
  'smartCube.telemetry.battery': 'Battery',
  'smartCube.telemetry.moves': 'Moves',
  'smartCube.telemetry.liveTps': 'Live TPS',
  'smartCube.telemetry.finalTps': 'Final TPS',
  'smartCube.telemetry.moveTape': 'Move Sequence',
  'smartCube.telemetry.waitingMove': 'Waiting for the first move',
  'smartCube.timer.ready': 'Ready',
  'smartCube.timer.scrambled': 'Scramble complete — make a move to start',
  'smartCube.timer.inspecting': 'WCA Inspection',
  'smartCube.timer.solving': 'Solve in progress',
  'smartCube.timer.solved': 'Solve complete',
  'smartCube.timer.scrambling': 'Guided scramble in progress',
  'smartCube.action.trackScramble': 'Track scramble step by step',
  'smartCube.action.trackScrambleShort': 'Guide',
  'smartCube.action.skipScramble': 'Confirm',
  'smartCube.action.quitScramble': 'Quit',
  'smartCube.action.quitScrambleDesc': 'Reset the cube and generate a new scramble.',
  'smartCube.action.nextScramble': 'Next scramble',
  'smartCube.scramble.readyBadge': 'Scramble complete',
  'smartCube.scramble.wrongMove': 'Incorrect move. The inverse was added to the scramble:',
  'smartCube.cfop.title': 'Live CFOP phases',
  'smartCube.cfop.active': 'Phase',
  'smartCube.cfop.completed': '4/4 completed',
  'smartCube.cfop.waiting': 'Cross • F2L • OLL • PLL',
  'smartCube.cfop.inProgress': 'In progress',
  'smartCube.cfop.phase': 'Phase',
  'smartCube.cfop.time': 'Time',
  'smartCube.cfop.steps': 'Moves',
  'smartCube.cfop.skipped': 'Skipped',
  'smartCube.analysis.title': 'Solve analysis',
  'smartCube.analysis.pauses': 'Pauses over 450 ms',
  'smartCube.analysis.noPauses': 'No pauses detected',
  'smartCube.analysis.regrips': 'Regrips detected',
  'smartCube.analysis.noRegrips': 'No regrips detected',
  'smartCube.analysis.recognition': 'Recognition',
  'smartCube.analysis.execution': 'Execution',
  'smartCube.pageTitle': 'GAN Smart Cube Bluetooth 3D',
  'smartCube.replay.title': '3D solve replay',
  'smartCube.replay.button': 'Details',
  'smartCube.replay.openPage': '3D replay',
  'smartCube.replay.share': 'Share',
  'smartCube.replay.linkCopied': 'Link copied',
  'smartCube.replay.sharedBadge': 'Shared solve',
  'smartCube.replay.backToCube': 'Smart Cube',
  'smartCube.replay.loading': 'Loading replay',
  'smartCube.replay.invalidLinkTitle': 'Invalid replay link',
  'smartCube.replay.invalidLinkDesc': 'This shared link is incomplete or invalid.',
  'smartCube.replay.notFoundTitle': 'Solve not found',
  'smartCube.replay.notFoundDesc': 'This solve is not available in this browser’s local history.',
  'smartCube.replay.copy': 'Copy',
  'smartCube.replay.copied': 'Copied',
  'smartCube.replay.reconstructionLabel': 'Reconstruction',
  'smartCube.replay.noMoves': 'No moves available to replay this solve.',
  'smartCube.replay.dragToRotate': 'Drag to rotate',
  'smartCube.replay.jumpToSegment': 'Jump to {{label}}',
  'smartCube.replay.seekLabel': 'Playback position',
  'smartCube.replay.start': 'Start',
  'smartCube.replay.prevTitle': 'Previous (-1)',
  'smartCube.replay.prevAria': 'Previous move',
  'smartCube.replay.play': 'Play',
  'smartCube.replay.playAction': 'Play',
  'smartCube.replay.pause': 'Pause',
  'smartCube.replay.replay': 'Replay',
  'smartCube.replay.nextTitle': 'Next (+1)',
  'smartCube.replay.nextAria': 'Next move',
  'smartCube.replay.end': 'End',
  'smartCube.replay.timingRealtime': 'Real-time',
  'smartCube.replay.timingUniform': 'Uniform',
  'smartCube.replay.shortcutSpaceKey': 'Space',
  'smartCube.replay.shortcutPlayPause': 'Play / Pause',
  'smartCube.replay.shortcutHomeEndKey': 'Home / End',
  'smartCube.replay.shortcutHomeEndDesc': 'Jump to start / end',
  'smartCube.replay.reconstructionTitle': 'CFOP Reconstruction',
  'smartCube.history.import': 'Import JSON / .gz',
  'smartCube.import.success': 'Import complete: {{added}} solve(s) added, {{skipped}} duplicate(s) skipped.',
  'smartCube.import.error': 'Unable to import the JSON file.',
  'smartCube.export.json': 'Export as JSON',
  'smartCube.export.jsonGz': 'Export as compressed JSON (.gz)',
  'smartCube.export.csv': 'Export statistics as CSV',
  'smartCube.export.cstimer': 'Export for csTimer',
  'smartCube.history.inspectSolve': 'View CFOP details',
  'smartCube.history.details': 'Details',
  'smartCube.stats.title': 'Session statistics',
  'smartCube.stats.solves': 'Solves',
  'smartCube.stats.best': 'Best',
  'smartCube.stats.worst': 'Slowest',
  'smartCube.stats.mo3': 'Mo3',
  'smartCube.stats.ao5': 'Ao5',
  'smartCube.stats.ao12': 'Ao12',
  'smartCube.stats.ao50': 'Ao50',
  'smartCube.stats.ao100': 'Ao100',
  'smartCube.stats.avgTps': 'Avg TPS',
  'smartCube.history.title': 'Solve history',
  'smartCube.history.empty': 'No solves recorded',
  'smartCube.history.export': 'Export',
  'smartCube.history.delete': 'Delete this solve',
  'smartCube.history.clear': 'Clear session',
  'smartCube.history.persistenceError': 'Unable to save solve history on this device. Export your solves to avoid losing them.',
  'smartCube.history.confirmClear': 'Delete all solves in this session?',
  'smartCube.history.toggle': 'History',
  'smartCube.history.solveNumber': 'Solve no. {{number}}',
  'smartCube.history.penaltyOk': 'OK',
  'smartCube.history.penaltyPlus2': '+2',
  'smartCube.history.penaltyDnf': 'DNF',
  'smartCube.view3d': 'Live 3D view',
  'smartCube.action.changeMac': 'Change MAC address',
  'smartCube.macModal.title': 'GAN 16 UI MAC address',
  'smartCube.macModal.subtitle': 'Required to decode Bluetooth data.',
  'smartCube.macModal.howToFind': 'To find the MAC address:',
  'smartCube.macModal.step1': 'Open a new browser tab, then: ',
  'smartCube.macModal.step2': 'Find your cube (for example, GAN-16ui-MAX).',
  'smartCube.macModal.step3': 'Copy the value in the “Address” column.',
  'smartCube.macModal.inputLabel': 'MAC address (12 hexadecimal characters)',
  'smartCube.macModal.errorInvalid': 'Enter 12 hexadecimal characters, with or without separators.',
  'smartCube.macModal.remember': 'Remember this MAC address on this device',
  'smartCube.macModal.privacy': 'The address stays on this device and will not be synced.',
  'smartCube.macModal.forget': 'Forget address',
  'smartCube.macModal.saveAndConnect': 'Save and connect',
  // Smart Cube Trends & Evolution Chart
  'smartCube.history.modalTitle': 'History and statistics',
  'smartCube.history.backToList': 'Back to list',
  'smartCube.history.tabDetails': 'Solve Details',
  'smartCube.history.tabTrends': 'Average trends',
  'smartCube.history.tabDistribution': 'Time Distribution',
  'smartCube.history.colTotal': 'Total',
  'smartCube.history.colSingle': 'Single Solve',
  'smartCube.history.colSteps': 'Steps',
  'smartCube.history.colTps': 'TPS',
  'smartCube.history.colFluency': 'Fluency',
  'smartCube.history.colAo5': 'AO5',
  'smartCube.history.colAo12': 'AO12',
  'smartCube.history.colActions': 'Actions',
  'smartCube.stats.periodDay': 'Day',
  'smartCube.stats.periodWeek': 'Week',
  'smartCube.stats.periodMonth': 'Month',
  'smartCube.stats.periodTotal': 'Total',
  'smartCube.stats.colMetric': 'Metric',
  'smartCube.stats.colValue': 'Value',
  'smartCube.stats.avgTime': 'Mean Time',
  'smartCube.stats.pbLabel': 'PB',
  'smartCube.stats.countLabel': 'Count',
  'smartCube.stats.avgSteps': 'Average moves',
  'smartCube.stats.avgTpsLabel': 'Average TPS',
  'smartCube.stats.avgFluency': 'Average fluency score',
  'smartCube.stats.avgPauses': 'Average pauses',
  'smartCube.stats.bestAo5': 'Best average of 5',
  'smartCube.stats.bestAo12': 'Best average of 12',
  'smartCube.stats.bestAo50': 'Best average of 50',
  'smartCube.stats.bestAo100': 'Best average of 100',
  'smartCube.trends.title': 'Solve time trends',
  'smartCube.trends.empty': 'Record at least 2 solves to display the evolution chart.',
  'smartCube.trends.notEnoughValid': 'Not enough valid solves',
  'smartCube.trends.bySolve': 'By solve',
  'smartCube.trends.byDate': 'Date and time',
  'smartCube.trends.single': 'Single solve',
  'smartCube.trends.pb': 'PB',
  'smartCube.trends.ao5': 'AO5',
  'smartCube.trends.ao12': 'AO12',
  'smartCube.trends.last50': 'Last 50',
  'smartCube.trends.last100': 'Last 100',
  'smartCube.trends.last200': 'Last 200',
  'smartCube.trends.rangeAll': 'All',
  'smartCube.trends.deltaPrev': 'Change from previous',
  'smartCube.trends.deltaPb': 'Change from personal best',
  'smartCube.trends.legend': 'Legend',
  'smartCube.trends.tooltipSolve': 'Solve #',
  'smartCube.trends.tooltipDate': 'Date',
  'smartCube.trends.tooltipScramble': 'Scramble',
  'smartCube.trends.tooltipTps': 'TPS',
  // Smart Cube PB Card Modal
  'smartCube.pbCard.title': 'Smart Cube personal best card',
  'smartCube.pbCard.button': 'Personal best card',
  'smartCube.pbCard.buttonTooltip': 'Share the Smart Cube personal best card',
  'smartCube.pbCard.singlePb': 'PERSONAL BEST',
  'smartCube.pbCard.turns': 'Turns',
  'smartCube.pbCard.tps': 'TPS',
  'smartCube.pbCard.cfopBreakdown': 'CFOP Breakdown',
  'smartCube.pbCard.f2lBreakdown': 'F2L Breakdown',
  'smartCube.pbCard.copyImage': 'Copy image',
  'smartCube.pbCard.downloadImage': 'Download PNG',
  'smartCube.pbCard.copied': 'Image copied',
  'smartCube.pbCard.copyText': 'Copy text',
  'smartCube.pbCard.textCopied': 'Text copied',
  // Smart Cube CFOP Algorithm Testing
  'smartCube.algoTest.title': 'Smart Cube algorithm practice',
  'smartCube.algoTest.backToAlgos': 'Back to algorithms',
  'smartCube.algoTest.setupTitle': 'Setup scramble',
  'smartCube.algoTest.setupDesc': 'Follow this guided scramble on the solved cube to create the case:',
  'smartCube.algoTest.skipScramble': 'Skip scramble (cube is already scrambled)',
  'smartCube.algoTest.statusScrambling': 'Follow the setup scramble step by step.',
  'smartCube.algoTest.statusWaitingStart': 'Ready — make a move to start the timer.',
  'smartCube.algoTest.statusSolving': 'Solve in progress',
  'smartCube.algoTest.statusCompleted': 'Stage complete',
  'smartCube.algoTest.stageF2L': 'Objective: insert the F2L pair into its slot.',
  'smartCube.algoTest.stageOLL': 'Objective: orient the last layer.',
  'smartCube.algoTest.stagePLL': 'Objective: complete the solve.',
  'smartCube.algoTest.retry': 'Try again',
  'smartCube.algoTest.bluetoothError': 'Bluetooth connection failed. Check that the cube is on and nearby.',
  'smartCube.algoTest.directAlgorithm': 'Algorithm to perform:',
  'smartCube.algoTest.testOnSmartCube': 'Test on Smart Cube',
  'smartCube.algoTest.moveSingular': 'move',
  'smartCube.algoTest.movePlural': 'moves',
  // F2L Breakdown in Solve History
  'smartCube.f2l.title': 'Details for the four F2L pairs',
  'smartCube.f2l.pair': 'Pair',
  'smartCube.f2l.slot': 'Slot',
  'smartCube.f2l.duration': 'Time',
  'smartCube.f2l.split': 'Split',
  'app.play.timer.title': 'Speed timer',
  'app.play.timer.description': 'csTimer-style timer for your real cube',
  'app.algos.eyebrow': 'Solving guides',
  'app.algos.title': 'Solving methods',
  'app.algos.description': 'Follow each method step by step or practise with specific cases.',
  'app.algos.simple2x2.tag': '2x2 · Beginner',
  'app.algos.simple2x2.title': 'Beginner method · 2x2',
  'app.algos.simple2x2.description': 'Solve the 2x2 in three clearly illustrated steps.',
  'app.algos.ortega2x2.tag': '2x2 · Intermediate',
  'app.algos.ortega2x2.title': 'Ortega method · 2x2',
  'app.algos.ortega2x2.description': 'Build the first face, then review seven OLL cases and the PBL cases.',
  'app.algos.simple3x3.tag': '3x3 · Beginner',
  'app.algos.simple3x3.title': 'Beginner method · 3x3',
  'app.algos.simple3x3.description': 'A complete, illustrated guide in seven steps.',
  'app.algos.cfop3x3.tag': '3x3 · Advanced',
  'app.algos.cfop3x3.title': 'CFOP method · 3x3',
  'app.algos.cfop3x3.description': 'F2L, 2-look and full OLL (57) and PLL (21) algorithms.',
  'app.algos.blind3x3.tag': '3x3 · Blindfolded',
  'app.algos.blind3x3.title': 'Old Pochmann · Speffz',
  'app.algos.blind3x3.description': 'An interactive Speffz lettering scheme, buffers, edge and corner setups, and parity.',
  'app.algos.simple4x4.tag': '4x4 · Beginner',
  'app.algos.simple4x4.title': 'Beginner method · 4x4',
  'app.algos.simple4x4.description': 'Build the centers, pair the edges, reduce to a 3x3, and handle parity.',
  'app.algos.yau4x4.tag': '4x4 · Advanced',
  'app.algos.yau4x4.title': 'Yau method · 4x4',
  'app.algos.yau4x4.description': 'Solve the centers and cross, pair edges 3-2-3, then handle parity.',
  'app.algos.professor5x5.tag': '5x5 · Advanced (Reduction)',
  'app.algos.professor5x5.title': 'Professor 5x5 Method',
  'app.algos.professor5x5.description': 'Build the centers, pair the edges, and solve the reduced 3x3.',
  'method.simple2x2.title': 'Beginner method · 2x2',
  'method.simple3x3.title': 'Beginner method · 3x3',
  'method.simple4x4.title': 'Beginner method · 4x4',
  'method.ortega2x2.title': 'Ortega method · 2x2',
  'method.cfop3x3.title': 'CFOP algorithms · {{section}}',
  'method.yau4x4.title': 'Yau method · 4x4 (speedsolving / CFOP)',
  'method.professor5x5.title': "5x5 Professor's Method (Francocube Cyril)",
  'common.back': 'Back',
  'common.loading': 'Loading...',
  'common.retry': 'Try again',
  'notFound.eyebrow': 'Error 404',
  'notFound.title': 'Page not found',
  'notFound.description': 'This page does not exist or has been moved.',
  'notFound.home': 'Back to home',
  'common.backHome': 'Back to home',
  'common.backCubes': 'Cube selection',
  'common.backAlgos': 'Back to methods',
  'common.close': 'Close',
  'common.delete': 'Delete',
  'common.case': 'Case',
  'common.algorithm': 'Algorithm',
  'common.name': 'Name',
  'common.nameLabel': 'Name:',
  'common.demo3d': '3D demonstration',
  'common.test': 'Practice',
  'common.learned': 'Learned',
  'common.markLearned': 'Mark as learned',
  'language.switchToEnglish': 'Switch to English',
  'language.switchToFrench': 'Switch to French',
  'move.ariaLabel': 'Move {{label}}',
  'game.record': 'Best: {{time}}',
  'game.case': 'Case: {{name}}',
  'game.resetCase': 'Reset case',
  'game.shuffle': 'Scramble',
  'game.generatingScramble': 'Generating scramble…',
  'game.scrambleGenerationError': 'Unable to generate a scramble. Please try again.',
  'game.showAlgorithm': 'Show algorithm',
  'game.hideAlgorithm': 'Hide algorithm',
  'game.locked': 'Locked',
  'game.free': 'Free',
  'game.moves': 'Moves: {{count}}',
  'game.caseSolved': 'Case solved',
  'game.cubeSolved': 'Cube solved',
  'game.currentTime': 'Current time: {{time}}',
  'game.cubeCanvasLabel': '3D {{size}}×{{size}}×{{size}} cube',
  'game.cubeCanvasHelp': 'Use the move controls or keyboard to turn the cube. Drag on the cube to turn a layer and drag the background to change the view.',
  'game.result': 'Time: {{time}} · Moves: {{count}}',
  'game.retryCase': 'Try this case again',
  'game.replay': 'Play again',
  'game.history': 'History',
  'game.htm': 'HTM',
  'game.stm': 'STM',
  'virtualHistory.title': '{{puzzle}} history',
  'virtualHistory.solveNumber': 'Solve no. {{number}}',
  'virtualHistory.empty': 'No solves recorded for {{puzzle}}.',
  'virtualHistory.clearConfirm': 'Delete all solves from the {{puzzle}} session?',
  'virtualHistory.back': 'Back',
  'virtualHistory.finalTime': 'Final time',
  'virtualHistory.copy': 'Copy',
  'virtualHistory.copied': 'Copied',
  'virtualHistory.noScramble': 'No scramble recorded',
  'virtualHistory.movesSimplified': 'Simplified moves ({{count}} STM)',
  'virtualHistory.rawMoves': 'Raw moves ({{count}})',
  'virtualHistory.solves': 'Solves',
  'virtualHistory.personalBest': 'Personal best',
  'virtualHistory.averageHtm': 'Average HTM',
  'virtualHistory.averageStm': 'Average STM',
  'virtualHistory.exportJson': 'Export JSON',
  'virtualHistory.exportCsv': 'Export CSV',
  'virtualHistory.clear': 'Clear session',
  'virtualHistory.time': 'Time',
  'virtualHistory.date': 'Date',
  'virtualHistory.actions': 'Actions',
  'timer.backToMenu': 'Back to menu',
  'timer.pageTitle': "Online Rubik's Cube Speed Timer",
  'timer.menu': 'Menu',
  'timer.session': 'Session',
  'timer.session.standard': 'Standard',
  'timer.session.practice': 'Practice',
  'timer.session.warmup': 'Warm-up',
  'timer.clearSession': 'Clear current session',
  'timer.clearConfirm': 'Clear all solves in this session?',
  'timer.storageError': 'Unable to read or save the session on this device.',
  'timer.randomStateBadge': 'RANDOM-STATE',
  'timer.randomStateGenerator': 'Random-state scrambles generated with cubing.js; not WCA-certified.',
  'timer.scrambleLoading': 'Generating scramble…',
  'timer.scrambleError': 'Unable to generate the scramble. Please try again.',
  'timer.retryScramble': 'Retry',
  'timer.exportCsTimer': 'Export session in csTimer format',
  'timer.noSolvesToExport': 'No solves to export in this session',
  'timer.pbCard.title': 'PB Record Card',
  'timer.pbCard.buttonTooltip': 'Share PB record card',
  'timer.pbCard.singlePb': 'SINGLE PB',
  'timer.pbCard.bestAo5': 'BEST AO5',
  'timer.pbCard.bestAo12': 'BEST AO12',
  'timer.pbCard.totalSolves': 'SOLVES',
  'timer.pbCard.copyText': 'Copy text (Discord)',
  'timer.pbCard.copyImage': 'Copy image',
  'timer.pbCard.downloadImage': 'Download PNG',
  'timer.pbCard.copied': 'Copied',
  'timer.current': 'Current',
  'timer.best': 'Best',
  'timer.metric.time': 'Time',
  'timer.metric.mo3': 'mo3',
  'timer.metric.ao5': 'ao5',
  'timer.metric.ao12': 'ao12',
  'timer.metric.ao50': 'ao50',
  'timer.metric.ao100': 'ao100',
  'timer.solves': 'Solves:',
  'timer.mean': 'Mean:',
  'timer.emptyHistory': 'No solves recorded yet',
  'timer.penaltyPlus2': '+2 second penalty',
  'timer.deleteTime': 'Delete this solve',
  'timer.previousScramble': 'Previous',
  'timer.nextScramble': 'Next scramble',
  'timer.copyScramble': 'Copy scramble',
  'timer.hidePreview': 'Hide 2D preview',
  'timer.showPreview': 'Show 2D preview',
  'timer.hold': 'Keep holding…',
  'timer.ready': 'Ready — release to start',
  'timer.stopHint': 'Press Space or click to stop',
  'timer.startHint': 'Hold Space or left-click to start',
  'timer.plusTwo': '+2 sec',
  'timer.undoSolve': 'Undo this solve',
  'timer.averageAo5': 'ao5 average:',
  'timer.averageAo12': 'ao12 average:',
  'timer.scramblePreview': 'Scramble preview ({{puzzle}})',
  'timer.openHistory': 'History & statistics',
  'timer.closeHistory': 'Close history',
  'algo.dragToRotate': 'Drag to rotate',
  'algo.step': 'Step {{current}} / {{total}}',
  'algo.start': 'Start',
  'algo.previous': 'Prev.',
  'algo.play': 'Play',
  'algo.pause': 'Pause',
  'algo.replay': 'Replay',
  'algo.next': 'Next',
  'algo.titleBack': 'Back to start',
  'algo.titlePrevious': 'Previous move',
  'algo.titleNext': 'Next move',
  'algo.testOnCube': 'Try on the cube',
  'algo.return': 'Back',
  'algo.categoryMenu': 'Open category menu',
  'algo.categories': 'Categories',
  'algo.training': 'CFOP practice · 3x3',
  'algo.selectStage': 'Choose a stage',
  'algo.onlyToLearn': 'Show unlearned only',
  'algo.showAll': 'Show all',
  'algo.learnedCount': '{{count}} / {{total}} learned',
  'algo.markedLearned': 'Marked as learned',
  'algo.notMarkedLearned': 'Mark as learned',
  'algo.selectMethod': 'All Ortega',
  'algo.filter.allYau': 'All Yau',
  'quiz.modeTitle': 'Recognition practice',
  'quiz.title': 'Case Recognition',
  'quiz.startTraining': 'Start recognition practice',
  'quiz.score': 'Score',
  'quiz.streak': 'Streak',
  'quiz.time': 'Time',
  'quiz.progress': 'Case {{current}} / {{total}}',
  'quiz.nextCase': 'Next case',
  'quiz.seeResults': 'View summary',
  'quiz.finishedTitle': 'Practice complete',
  'quiz.finishedSubtitle': 'You reviewed all cases in this set without repetition.',
  'quiz.restart': 'Restart quiz',
  'quiz.accuracy': 'Accuracy',
  'quiz.bestStreak': 'Best streak',
  'quiz.avgTime': 'Average time',
  'quiz.testOnCube': 'Practice in 3D',
  'bld.title': '3x3 blindfolded solving · Old Pochmann and Speffz',
  'bld.interactivePattern': 'Interactive Speffz notation (A to X)',
  'bld.patternHelp': 'Select a letter to review its setup and 3D demonstration.',
  'bld.edges': 'Edges (buffer B → target D)',
  'bld.corners': 'Corners (buffer A → target P)',
  'bld.buffer': 'Buffer',
  'bld.target': 'Target',
  'bld.orientation': 'Orientation: white on top (U), green in front (F)',
  'bld.coreAlgorithms': 'Core algorithms for edges, corners, and parity',
  'bld.coreHelp': 'Blindfolded solving relies on these three algorithms derived from CFOP.',
  'bld.setups.edges': 'Edge setup table (buffer B → target D + T-perm)',
  'bld.setups.corners': 'Corner setup table (buffer A → target P + modified Y-perm)',
  'bld.setups.help': 'Select a letter to see the full sequence: setup, algorithm, and setup undo.',
  'bld.allFaces': 'All (24)',
  'bld.face': 'Face {{face}}',
  'bld.piece': 'Piece {{position}}',
  'bld.setup': 'Setup:',
  'bld.undo': 'Undo:',
  'bld.noSetup': 'None',
  'bld.viewSetup': 'View setup + algorithm',
  'bld.learnSetup': 'Mark setup as learned',
  'bld.edgesTab': 'Edges',
  'bld.cornersTab': 'Corners',
  'bld.tabGuide': '1. Guide and Speffz notation',
  'bld.tabCore': '2. Core algorithms',
  'bld.tabEdges': '3. Edge setup moves',
  'bld.tabCorners': '4. Corner setup moves',
  'bld.roleBuffer': 'BUFFER',
  'bld.roleTarget': 'TARGET'
});

const stepTranslations = {
  s2_step1: {
    title: 'Step 1: Build the white face',
    subtitle: 'Build the first white layer and align the side colors.',
    explanation: [
      'A 2x2 has eight corners. Choose a white corner and place it at the bottom-front-left. Note its side color; the adjacent corner must have that color and white.',
      'Place the white corner to insert directly above its slot at the front-right, then check the orientation of its white sticker:'
    ]
  },
  s2_step2: {
    title: 'Step 2: Orient the yellow corners',
    subtitle: 'Turn all yellow stickers upward with one algorithm.',
    explanation: [
      'Use the Sune algorithm (R U R\' U R U2 R\') to turn all yellow corners upward.',
      'Position the cube before performing the algorithm:\n• If one yellow corner faces up, place it at the front-left.\n• If none face up, turn the top layer until a yellow sticker is on the left side.\n• If two face up, turn the top layer until a yellow sticker is at the front-left.'
    ]
  },
  s2_step3: {
    title: 'Step 3: Permute the final corners',
    subtitle: 'Permute the final corners to complete the solve.',
    explanation: [
      '1. Turn the top layer to align as many side colors as possible. Find two adjacent corners with matching side colors.',
      '2. Place the matching pair on the left and perform the algorithm to permute the two right-hand corners. If no pair is aligned, perform the algorithm once first.'
    ]
  },
  step1_cross: {
    title: 'Step 1: Form the daisy and white cross',
    subtitle: 'Align the white edges with the side centers.',
    explanation: [
      '1. Place the yellow center on top. Find the four white edges and arrange them around it to form a daisy.',
      '2. To insert each edge in the cross, align its side color with the matching center, then turn that face 180 degrees (F2).',
      '3. Repeat for all four edges. The white cross should align with the side centers. Use one of the cases below if an edge is flipped or stuck on the side.'
    ]
  },
  step2_corners: {
    title: 'Step 2: Insert the four white corners',
    subtitle: 'Complete the white face and its first matching layer.',
    explanation: [
      '1. Place the white cross on the bottom. Find a white corner on the top layer and note its other two colors. Turn U to place it above the slot between the matching centers.',
      '2. Check whether the white sticker faces right, front, or up, then use the corresponding insertion algorithm:'
    ]
  },
  step3_belge: {
    title: 'Step 3: Solve the second layer',
    subtitle: 'Insert the four edges into their slots.',
    explanation: [
      '1. Keep the white face on the bottom. Find a top-layer edge without yellow. Turn U until its front color matches the corresponding center.',
      '2. Identify whether the second color belongs in the right or left slot. Use the corresponding algorithm to insert the edge without disturbing solved pieces.'
    ]
  },
  step4_yellow_cross: {
    title: 'Step 4: Form the yellow cross',
    subtitle: 'Orient the last-layer edges.',
    explanation: [
      'Look only at the yellow edges on the top face, ignoring the corners. The pattern is a dot, an L shape, or a line.',
      'Use the algorithm F (R U R\' U\') F\':\n1. Turn the front face (F).\n2. Perform R U R\' U\'.\n3. Restore the front face (F\').\n\n• For the L shape, position the oriented edges at the top and left.\n• Hold the line horizontally.'
    ]
  },
  step5_yellow_edges: {
    title: 'Step 5: Permute the yellow edges',
    subtitle: 'Match each yellow-cross edge with its side center.',
    explanation: [
      '1. Turn the top layer (U). You can always match at least two edges with their centers.',
      '2. If the correctly aligned edges are adjacent, place them at the back and on the right. If they are opposite each other, perform the algorithm once from any position. Then apply the Sune algorithm to permute the edges.'
    ]
  },
  step6_yellow_corners_pos: {
    title: 'Step 6: Position the yellow corners',
    subtitle: 'Put each corner in its correct slot, even if it is not oriented yet.',
    explanation: [
      '1. A corner is correctly positioned when its three colors match the surrounding faces, even if the yellow sticker does not face up yet.',
      '2. If one corner is correctly positioned, keep it at the front-right. If none are, perform the algorithm once from any position. Apply the algorithm again to permute the other three corners.'
    ]
  },
  step7_yellow_corners_orient: {
    title: 'Step 7: Orient the final corners',
    subtitle: 'Complete the solve.',
    explanation: [
      'All corners are correctly positioned. Orient them in place so the yellow stickers face up.',
      'Place the two corners to orient on the right, then perform the algorithm in two parts:\n• (R U2 R\' U\' R U\' R\')\n• (L\' U2 L U L\' U L).'
    ]
  },
  s4_step1_centers: {
    title: 'Step 1: Build the six centers',
    subtitle: 'Group the four center pieces of each color without mixing them.',
    explanation: [
      '1. Why start with the centers? On a 4x4, centers are not fixed. Each center is a 2x2 block made of four small pieces. Build the white center first, then the yellow center opposite it.',
      '2. The bar rule: do not place center pieces one at a time. First make a bar of two matching pieces, make a second bar, then join them.',
      '3. Side-color order: with white on the bottom and yellow on top, follow the official order as you turn right: red → green → orange → blue. Red is opposite orange; green is opposite blue.'
    ]
  },
  s4_step2_edges: {
    title: 'Step 2: Pair the edges',
    subtitle: 'Pair each matching edge to reduce the 4x4 to a 3x3.',
    explanation: [
      '1. Find two matching edge pieces (the same two colors, such as white and red) and place them on the front face, one on the left and one on the right.',
      '2. If the two pieces are on the same horizontal line, first flip one in place with the short algorithm (R U R\' F R\' F\' R).',
      '3. Once the pieces are offset (one above the other), turn the inner slice (Uw\') to pair them. Replace that edge with an unsolved top edge (R U R\'), then restore the centers (Uw).'
    ]
  },
  s4_step3_3x3: {
    title: 'Step 3: Solve the reduced cube',
    subtitle: 'Use only the outer faces (R, L, U, D, F, B).',
    explanation: [
      'Once the six centers are built and the twelve edges are paired, the 4x4 is reduced to a 3x3.',
      'From this point on, do not turn inner slices (Uw, Rw, and so on) independently. Follow the 3x3 solving steps:\n• White cross\n• First-layer corners\n• Second layer\n• Yellow cross and last layer. A parity case may occur; see Step 4.'
    ]
  },
  s4_step4_parity: {
    title: 'Step 4: Handle 4x4 parity cases',
    subtitle: 'Fix a flipped yellow edge (OLL parity) or a final edge swap (PLL parity).',
    explanation: [
      'A 4x4 can produce parity cases that do not occur on a 3x3:',
      '• OLL parity: while forming the yellow cross, one edge may remain flipped. Hold it at the front and perform the OLL parity algorithm.\n• PLL parity: at the end of the solve, two opposite edges or two corners may need to be swapped. Perform the corresponding PLL parity algorithm.'
    ]
  },
  bld_step1: {
    title: '1. The basics: orientation and Speffz notation',
    subtitle: 'Learn the universal A-to-X lettering scheme across all six faces.',
    content: [
      'Keep the cube in a fixed orientation: white center on top (U) and green center facing you (F). Orange is on the left (L), red on the right (R), blue at the back (B), and yellow on the bottom (D).',
      'Speffz assigns four letters to each face, clockwise from the top-left corner or edge:\n• Top (U - white): A, B, C, D\n• Left (L - orange): E, F, G, H\n• Front (F - green): I, J, K, L\n• Right (R - red): M, N, O, P\n• Back (B - blue): Q, R, S, T\n• Bottom (D - yellow): U, V, W, X'
    ]
  },
  bld_step2: {
    title: '2. Buffers, targets, and execution algorithms',
    subtitle: 'Swap one piece at a time with the setup + algorithm + setup undo sequence.',
    content: [
      'In Old Pochmann, solve pieces one at a time from a fixed starting position (the buffer) to a fixed target:\n• Edges: the buffer is B (the white sticker on edge UR), and the target is D (the white sticker on edge UL). Swap them with a T-perm.\n• Corners: the buffer is A (the white sticker on corner UBL), and the target is P (the red sticker on corner DFR). Swap them with the modified Y-perm.',
      'To send the buffer to any letter:\n1. Perform that letter\'s setup move to bring it to the target without disturbing the buffer.\n2. Perform the swap algorithm (T-perm for an edge, modified Y-perm for a corner).\n3. Undo the setup move exactly.'
    ]
  },
  bld_step3: {
    title: '3. Tracing, memorization, and cycle breaks',
    subtitle: 'Build your letter sequence and handle closed cycles.',
    content: [
      'Tracing: check which letter is currently in the buffer (B for edges, A for corners). Write down the letter where that piece belongs. Then check which letter is in that position, write it down, and continue until the cycle closes.',
      'Cycle break: if tracing returns to a buffer piece (B or M for edges; A, E, or R for corners) before the cube is solved, the cycle is closed. Choose any letter belonging to an unsolved piece, send it to the buffer, and continue until you return to that piece.',
      'Flipped or twisted piece: if an edge is in the correct slot but flipped, solve it by adding its two letters (for example, C then I). Use the same idea for a twisted corner; two letters will orient it correctly.'
    ]
  },
  bld_step4: {
    title: '4. Parity (an odd number of letters)',
    subtitle: 'Correct the extra corner or edge swap caused by odd-length memorization.',
    content: [
      'Each T-perm swaps the target edge and the two right-hand corners. If you execute an even number of letters, these extra swaps cancel out.',
      'If you memorized an odd number of edge letters (and therefore an odd number of corner letters), you have parity. Perform the Ra-perm once after solving all edges and before starting the corners.'
    ]
  },
  bld_step5: {
    title: '5. A complete solve, from start to finish',
    subtitle: 'Follow this order to memorize and execute without missing a step.',
    content: [
      '1. Memorize the corners first. Group the letters in pairs and associate them with images or words.',
      '2. Memorize the edges next using syllables or words.',
      '3. Put on the blindfold and solve the edges while they are still fresh: setup + T-perm + setup undo.',
      '4. If the number of letters was odd, perform the parity algorithm (Ra-perm).',
      '5. Finish by solving the corners from the memorized sequence: setup + modified Y-perm + setup undo.'
    ]
  }
};

for (const [id, step] of Object.entries(stepTranslations)) {
  for (const field of ['title', 'subtitle']) {
    messages[`data.step.${id}.${field}`] = step[field];
  }
  for (const [index, text] of (step.explanation || step.content).entries()) {
    const field = step.explanation ? 'explanation' : 'content';
    messages[`data.step.${id}.${field}.${index}`] = text;
  }
}

const caseTranslations = {
  s2_c1_right: {
    name: 'White sticker facing right',
    description: 'Perform R U R\' to insert the corner into its slot.'
  },
  s2_c1_front: {
    name: 'White sticker facing front',
    description: 'Perform U R U\' R\' to insert the corner into its slot.'
  },
  s2_c1_up: {
    name: 'White sticker facing up',
    description: 'Repeat the sequence R U R\' U\' three times.'
  },
  s2_sune: {
    name: 'Sune',
    description: 'Orients the last-layer corners.'
  },
  s2_niklas_swap: {
    name: 'Swap the two right-hand corners',
    description: 'Keep the solved bar on the left and swap the two right-hand corners.'
  },
  s3_cross_flip: {
    name: 'Reorient a white edge',
    description: 'Use this case when the white edge is in the correct slot but its white sticker faces forward instead of up.'
  },
  s3_cross_insert: {
    name: 'Extract an edge from the second layer',
    description: 'Moves the edge on the right up without disturbing the edges already inserted.'
  },
  s3_c1_right: {
    name: 'White sticker facing right',
    description: 'Perform R U R\' to insert the corner into its slot.'
  },
  s3_c1_front: {
    name: 'White facing you',
    description: 'Perform U R U\' R\' to insert the corner into its slot.'
  },
  s3_c1_up: {
    name: 'White sticker facing up',
    description: 'Repeat the sequence R U R\' U\' three times.'
  },
  s3_belge_droite: {
    name: 'Insert to the right',
    description: 'Insert the edge into the right-hand slot.'
  },
  s3_belge_gauche: {
    name: 'Insert to the left',
    description: 'Insert the edge into the left-hand slot.'
  },
  s3_yc_line: {
    name: 'From the horizontal line',
    description: 'Hold the line horizontally and perform the algorithm once.'
  },
  s3_yc_l: {
    name: 'From the L-shaped pattern',
    description: 'Place the L-shaped pattern at the top-left, then perform the algorithm twice.'
  },
  s3_yc_dot: {
    name: 'From the dot pattern',
    description: 'From the dot, perform the algorithm twice: first to create the L shape, then to form the cross.'
  },
  s3_chair: {
    name: 'Sune with final adjustment',
    description: 'Swaps the two front and left edges while leaving the back and right edges in place.'
  },
  s3_friends: {
    name: 'Niklas',
    description: 'Permutes three corners while keeping the front-right corner in place.'
  },
  s3_double_chair: {
    name: 'Orient the final two corners',
    description: 'Orients the two right-hand corners without moving the other pieces.'
  },
  s4_center_swap: {
    name: 'Insert a bar without breaking the other centers',
    description: 'Raise the right half with the bar (Rw), turn the top twice (U2) to swap it with the other bar, then lower it (Rw\').'
  },
  s4_center_last: {
    name: 'Swap two pieces between the top and front centers',
    description: 'Use this wide-turn variant of Sune to exchange center pieces.'
  },
  s4_edge_pair_basic: {
    name: 'Pair two edges (slice, replace, restore)',
    description: 'Turn the inner slice (Uw\') to pair the edges, replace the pair with another edge using (R U R\'), then restore the centers (Uw).'
  },
  s4_edge_flip: {
    name: 'Flip the right edge and pair the last two',
    description: 'For the final two edge pairs, place them opposite each other on the same line and perform this algorithm.'
  },
  s4_3x3_belge: {
    name: '3x3 edge insertion on a 4x4',
    description: 'The two pieces of the edge move together as one 3x3 edge.'
  },
  s4_oll_parity: {
    name: 'OLL parity (flip one yellow edge)',
    description: 'Hold the misoriented edge at the front. The algorithm alternates U2 turns with Rw and Lw moves.'
  },
  s4_pll_parity: {
    name: 'PLL parity (swap two opposite edges)',
    description: 'Swaps the front and back edge pairs (2R2 means turn only the inner right slice twice).'
  },
  ort_f1_right: {
    name: 'Right insertion',
    description: 'Insert the front-right corner into the bottom layer.'
  },
  ort_f1_front: {
    name: 'Front insertion',
    description: 'Insert a corner whose white sticker faces you.'
  },
  ort_f1_up: {
    name: 'White facing up',
    description: 'Orient and insert a corner with its white sticker facing up.'
  },
  ort_pbl_diag_diag: {
    name: 'Diagonal / diagonal (no bars)',
    description: 'There is no bar on either layer; this swaps corners diagonally on both layers.'
  },
  ort_pbl_adj_adj: {
    name: 'Adjacent / adjacent (two bars in front)',
    description: 'There is one bar on each layer; place both bars facing you.'
  },
  ort_pbl_adj_diag: {
    name: 'Top adjacent / bottom diagonal',
    description: 'There is a bar on top (place it facing you) and no bar on the bottom.'
  },
  ort_pbl_diag_adj: {
    name: 'Top diagonal / bottom adjacent',
    description: 'There is no bar on top and one on the bottom; place the bottom bar facing you.'
  },
  ort_pbl_j: {
    name: 'Top adjacent / bottom solved (J-perm)',
    description: 'The bottom layer is solved, with one bar on the left of the top layer.'
  },
  ort_pbl_y: {
    name: 'Top diagonal / bottom solved (Y-perm)',
    description: 'The bottom layer is solved; swap the top corners diagonally.'
  },
  yau_opp_center: {
    name: 'Second opposite center (yellow)',
    description: 'Insert the second bar into the top center without breaking the bottom center.'
  },
  yau_cross_edge: {
    name: 'Pair and place a cross edge',
    description: 'Pair a white edge and insert it into the cross while keeping one slot open.'
  },
  yau_center_sune: {
    name: 'Bar swap (Rw-Sune)',
    description: 'Swap two center pieces between faces U and F without disturbing the three cross edges.'
  },
  yau_center_comm: {
    name: 'Insert a side bar',
    description: 'Complete the last two adjacent centers while keeping the three cross edges intact.'
  },
  yau_last_cross: {
    name: 'Fourth cross edge',
    description: 'Pair the fourth white edge, then insert it to complete the cross.'
  },
  yau_323_cycle: {
    name: 'Cycle two pairs (Uw back and forth)',
    description: 'Offset Uw to make a pair on the right, insert the next piece, then undo Uw to make the second pair.'
  },
  yau_last_2_edges: {
    name: 'Final two pairs (flip algorithm)',
    description: 'Solves the last two edges, which sit opposite each other in the front-right and front-left slots.'
  },
  yau_oll_lucas: {
    name: 'Lucas parity (standard algorithm)',
    description: 'An OLL parity variant using Rw and U2 moves.'
  },
  yau_oll_pure: {
    name: 'Pure OLL parity (double flip)',
    description: 'A variant without an x rotation to flip the front edge.'
  },
  yau_pll_opp: {
    name: 'Opposite PLL parity (pure)',
    description: 'Swaps the two opposite edges (UF and UB).'
  },
  yau_pll_adj: {
    name: 'Adjacent PLL parity',
    description: 'Swaps two adjacent edges (UF and UR) using a setup Sexy Move.'
  },
  yau_pll_diag_corners: {
    name: 'Swap two adjacent corners (T-perm + parity)',
    description: 'Swaps only the two right-hand corners (PLL parity combined with a T-perm).'
  },
  prof_center_bar: {
    name: 'Insert a center bar',
    description: 'Move the side bar to the top with Rw, offset it with U2, then restore the slice with Rw\'.'
  },
  prof_center_swap: {
    name: 'Swap center pieces (Rw-Sune)',
    description: 'Exchange selected pieces between the top (U) and front (F) centers without affecting opposite centers.'
  },
  prof_center_comm: {
    name: 'Center-corner commutator',
    description: 'Exchange one isolated center-corner piece between the top and side centers.'
  },
  prof_edge_pair: {
    name: 'Pair a wing with the center edge',
    description: 'Turn Uw\' to pair the wing with the center edge, move the pair to the top with R U R\', then restore the centers with Uw.'
  },
  prof_edge_flip: {
    name: 'Flip an edge in place',
    description: 'Flip the right edge so its colors align with the opposite edge before pairing.'
  },
  prof_last_edge_wings: {
    name: 'Swap the two remaining edge wings',
    description: 'Place the two incomplete edges opposite each other on the left and right slices, then flip and restore the centers.'
  },
  prof_last_edge_inner: {
    name: 'Swap wings with the inner slice (2R)',
    description: 'Swap two edge wings between the front-left and front-right positions using 2R turns.'
  },
  prof_parity_edge: {
    name: 'Center-edge parity (Francocube)',
    description: 'Place the affected edge at UF. This algorithm flips the center edge without moving the wings or centers.'
  },
  prof_3x3_sune: {
    name: 'Final-layer orientation (Sune)',
    description: 'Use the standard OLL and PLL algorithms to complete the solve.'
  },
  bld_edge_tperm: {
    name: 'Edge swap (T-perm)',
    description: 'Swaps buffer B (UR) with target D (UL), while also swapping the two right-hand corners (UFR ↔ UBR).'
  },
  bld_corner_yperm: {
    name: 'Corner swap (modified Y-perm)',
    description: 'Without the opening F or final F\', this Y-perm swaps buffer A (UBL) directly with target P (the red sticker on DFR), while also swapping edges UB and UL.'
  },
  bld_parity_raperm: {
    name: 'Parity algorithm (Ra-perm)',
    description: 'Perform this after the edges and before the corners only when you memorized an odd number of letters.'
  }
};

for (const [id, fields] of Object.entries(caseTranslations)) {
  for (const [field, value] of Object.entries(fields)) {
    messages[`data.case.${id}.${field}`] = value;
  }
}

const groupTranslations = {
  'data.group.ortega.FACE1.title': 'Step 1: Build the first face',
  'data.group.ortega.FACE1.description': 'In Ortega, the first face (usually white) is built without solving the layer. The corners can be permuted later.',
  'data.group.ortega.OLL.title': 'Step 2: OLL on the 2x2',
  'data.group.ortega.OLL.description': 'Orient the yellow corners using the algorithm for the corresponding case:',
  'data.group.ortega.PBL.title': 'Step 3: PBL — permute both layers',
  'data.group.ortega.PBL.description': 'Count the matching color bars on the top (U) and bottom (D) layers:',
  'data.group.yau.CENTERS_CROSS.title': 'Steps 1 and 2: Opposite centers and three cross edges',
  'data.group.yau.CENTERS_CROSS.description': 'Build the white and yellow centers, then place three white cross edges in their final positions on D. Leave one slot open for the next steps.',
  'data.group.yau.LAST_CENTERS.title': 'Step 3: Build the last four centers',
  'data.group.yau.LAST_CENTERS.description': 'Use the Rw slice and U face to build the four side centers while preserving the three cross edges and the open slot.',
  'data.group.yau.PAIRING_323.title': 'Step 4: Complete the cross and pair edges 3-2-3',
  'data.group.yau.PAIRING_323.description': 'After placing the fourth cross edge, pair the remaining eight edges in three sequences (three, two, then three) using Uw and Uw\'. Then continue to F2L.',
  'data.group.yau.OLL_PARITY.title': 'Step 5: OLL parity (Lucas parity)',
  'data.group.yau.OLL_PARITY.description': 'After F2L, if an odd number of yellow edges are oriented (one or three), perform the standard Lucas parity algorithm.',
  'data.group.yau.PLL_PARITY.title': 'Step 6: PLL parity and related cases',
  'data.group.yau.PLL_PARITY.description': '4x4 last-layer permutation cases: swap two opposite or adjacent edges, or two corners.',
  'data.group.cfop.PLL.0': 'Edge-only permutations',
  'data.group.cfop.PLL.1': 'Corner-only permutations',
  'data.group.cfop.PLL.2': 'Swap two adjacent corners',
  'data.group.cfop.PLL.3': 'Swap two diagonal corners',
  'data.group.cfop.PLL.4': 'G-perms (double cycles)',
  'data.group.cfop.2-LOOK OLL.0': 'Step 1: Orient the edges (yellow cross)',
  'data.group.cfop.2-LOOK OLL.1': 'Step 2: Orient the corners (OCLL)',
  'data.group.cfop.OLL.0': 'Oriented cross (OCLL)',
  'data.group.cfop.OLL.1': 'T shapes',
  'data.group.cfop.OLL.2': 'Squares',
  'data.group.cfop.OLL.3': 'C shapes',
  'data.group.cfop.OLL.4': 'W shapes',
  'data.group.cfop.OLL.5': 'Correct corners, flipped edges',
  'data.group.cfop.OLL.6': 'P shapes',
  'data.group.cfop.OLL.7': 'I shapes',
  'data.group.cfop.OLL.8': 'Fish shapes',
  'data.group.cfop.OLL.9': 'Knight shapes',
  'data.group.cfop.OLL.10': 'Irregular shapes',
  'data.group.cfop.OLL.11': 'L shapes',
  'data.group.cfop.OLL.12': 'Lightning bolts',
  'data.group.cfop.OLL.13': 'No correctly oriented edges',
  'data.group.cfop.F2L.0': 'Basic inserts',
  'data.group.cfop.F2L.1': 'White sticker on the side, different colors on top',
  'data.group.cfop.F2L.2': 'White sticker on the side, matching colors on top',
  'data.group.cfop.F2L.3': 'White sticker on top, edge on top',
  'data.group.cfop.F2L.4': 'Pieces on top, incorrectly paired',
  'data.group.cfop.F2L.5': 'Corner in the slot (bottom layer)',
  'data.group.cfop.F2L.6': 'Edge in the slot (middle layer)',
  'data.group.cfop.F2L.7': 'Corner and edge already in the slot',
  'data.group.cfop.2-LOOK PLL.0': 'Step 1: Permute the corners (diagonal or adjacent)',
  'data.group.cfop.2-LOOK PLL.1': 'Step 2: Permute the edges (Ua, Ub, Z, H)',
  'data.section.ortega.ALL': 'All Ortega cases',
  'data.section.ortega.FACE1': '1. First face',
  'data.section.ortega.OLL': '2. OLL (7 cases)',
  'data.section.ortega.PBL': '3. PBL',
  'data.section.yau.ALL': 'All Yau cases',
  'data.section.yau.CENTERS_CROSS': '1. Centers and three cross edges',
  'data.section.yau.LAST_CENTERS': '2. Last four centers',
  'data.section.yau.PAIRING_323': '3. 3-2-3 edge pairing',
  'data.section.yau.OLL_PARITY': '4. OLL parity',
  'data.section.yau.PLL_PARITY': '5. PLL parity',
  'data.section.professor.ALL': '5x5 overview',
  'data.section.professor.CENTERS': '1. Six centers',
  'data.section.professor.EDGES': '2. Edge pairing',
  'data.section.professor.LAST_EDGES': '3. Last two edges',
  'data.section.professor.PARITY': '4. 5x5 parity',
  'data.section.professor.REDUCTION_3X3': '5. Reduce to 3x3',
  'data.section.bld.GUIDE': '1. Guide and Speffz notation',
  'data.section.bld.CORE_ALGOS': '2. Core algorithms',
  'data.section.bld.EDGES_SETUP': '3. Edge setup moves',
  'data.section.bld.CORNERS_SETUP': '4. Corner setup moves',
  'data.group.professor.CENTERS.title': 'Step 1: Build the six centers with 1x3 bars',
  'data.group.professor.CENTERS.description': 'Each 5x5 center contains nine pieces: one fixed center, four center corners, and four center edges. Build three 1x3 bars per face, starting with the middle bar.',
  'data.group.professor.EDGES.title': 'Step 2: Pair the twelve edges in groups of three',
  'data.group.professor.EDGES.description': 'Each 5x5 edge has three pieces: one center edge and two wings. Use the Slice-Flip-Slice technique to pair the wings with their center edge.',
  'data.group.professor.LAST_EDGES.title': 'Step 3: Solve the last two edges',
  'data.group.professor.LAST_EDGES.description': 'Once ten edges are paired, place the two remaining edges opposite each other on the front face and solve them.',
  'data.group.professor.PARITY.title': 'Step 4: 5x5 parity — flipped center edge',
  'data.group.professor.PARITY.description': 'On a 5x5, the parity case occurs when the two wings are oriented but the center edge is flipped. Use the corresponding algorithm.',
  'data.group.professor.REDUCTION_3X3.title': 'Step 5: Solve the reduced 3x3',
  'data.group.professor.REDUCTION_3X3.description': 'After building all six centers and pairing all twelve edges, solve the reduced 5x5 as a standard 3x3 using the cross, F2L, OLL, and PLL.',
  'data.section.cfop.F2L': 'F2L',
  'data.section.cfop.2-LOOK OLL': '2-LOOK OLL',
  'data.section.cfop.OLL': 'OLL (57)',
  'data.section.cfop.2-LOOK PLL': '2-LOOK PLL',
  'data.section.cfop.PLL': 'PLL (21)',
  'data.face.bld.U': 'U (top - white)',
  'data.face.bld.L': 'L (left - orange)',
  'data.face.bld.F': 'F (front - green)',
  'data.face.bld.R': 'R (right - red)',
  'data.face.bld.B': 'B (back - blue)',
  'data.face.bld.D': 'D (bottom - yellow)'
};

Object.assign(messages, groupTranslations);

const categoryTranslations = {
  '2x2 Simple - Étape 1': '2x2 beginner - step 1',
  '2x2 Simple - Étape 2': '2x2 beginner - step 2',
  '2x2 Simple - Étape 3': '2x2 beginner - step 3',
  'Étape 1 - Croix': 'Step 1 - Cross',
  'Étape 2 - 1ère Couronne': 'Step 2 - First layer',
  'Étape 3 - 2ème Couronne': 'Step 3 - Middle layer',
  'Étape 4 - Croix Jaune': 'Step 4 - Yellow cross',
  'Étape 5 - Arêtes Jaunes': 'Step 5 - Yellow edges',
  'Étape 6 - Placer les Coins': 'Step 6 - Position the corners',
  'Étape 7 - Orienter les Coins': 'Step 7 - Orient the corners',
  '4x4 Simple - Étape 1': '4x4 beginner - step 1',
  '4x4 Simple - Étape 2': '4x4 beginner - step 2',
  '4x4 Simple - Étape 3': '4x4 beginner - step 3',
  '4x4 Simple - Étape 4': '4x4 beginner - step 4',
  'Centres 5x5': '5x5 centers',
  'Arêtes 5x5': '5x5 edges',
  'Dernières arêtes': 'Last edges',
  'Parité 5x5': '5x5 parity',
  'Étape 3x3': '3x3 stage',
  'Ortega - Face 1': 'Ortega - first face',
  'Ortega - OLL': 'Ortega - OLL',
  'Ortega - PBL': 'Ortega - PBL',
  'Yau - Centres': 'Yau - centers',
  'Yau - Croix': 'Yau - cross',
  'Yau - 4 Centres': 'Yau - four centers',
  'Yau - Croix finale': 'Yau - final cross edge',
  'Yau - 3-2-3 Pairing': 'Yau - 3-2-3 pairing',
  'Yau - Parité OLL': 'Yau - OLL parity',
  'Yau - Parité PLL': 'Yau - PLL parity',
  'BLD - Arêtes (Buffer B ↔ Cible D)': 'BLD - edges (buffer B ↔ target D)',
  'BLD - Coins (Buffer A ↔ Cible P)': 'BLD - corners (buffer A ↔ target P)',
  'BLD - Parité (Entre Arêtes et Coins)': 'BLD - parity (between edges and corners)'
};

for (const [key, value] of Object.entries(frenchMessages)) {
  if (key.startsWith('data.case.') && key.endsWith('.category')) {
    messages[key] = categoryTranslations[value] || value;
  }
  if (key.startsWith('data.case.') && key.endsWith('.name') && messages[key] === '') {
    messages[key] = value;
  }
  if (key.startsWith('data.case.') && key.endsWith('.pos')) {
    messages[key] = value;
  }
}

const speffzColors = {
  U: 'white',
  L: 'orange',
  F: 'green',
  R: 'red',
  B: 'blue',
  D: 'yellow'
};

for (const [index, item] of EDGE_SETUPS.entries()) {
  const face = item.face[0];
  messages[`data.case.${item.id}.name`] = `Edge ${item.letter} (${item.pos})`;
  messages[`data.case.${item.id}.category`] = `BLD edge · face ${face} (${speffzColors[face]})`;
  messages[`data.case.${item.id}.face`] = `${face} (${speffzColors[face]})`;
  messages[`data.case.${item.id}.pos`] = item.pos;
  messages[`data.case.${item.id}.note`] = [
    'Bring A to target D without disturbing buffer B.',
    'Buffer piece (with M); never execute this setup.',
    'Bring C to target D.',
    'Direct target: no setup; perform the T-perm directly.',
    'Same edge as D, oriented toward the orange face.',
    'Turn the equatorial slice, then move the edge up to D.',
    'Move the edge to LF, then perform Dw\' L.',
    'Move the back slice to the left.',
    'Same edge as C, oriented toward the green face.',
    'Half-turn Dw2, then move the edge up with L.',
    'Lower with Lw, then align with D L2.',
    'Direct insertion in one move.',
    'Side sticker of buffer B (edge UR).',
    'Turn Dw, then move the edge up with L.',
    'Bring RD to the left, then orient it toward D.',
    'Turn Dw\', then move the edge up with L\'.',
    'Same edge as A, oriented toward the blue face.',
    'Turn Lw\', then perform D\' L2.',
    'Half-turn Dw2, then move the edge up with L\'.',
    'Align below L, then move the edge up with L2.',
    'Turn the bottom layer twice, then perform L2.',
    'Quarter-turn D, then perform L2.',
    'Move the edge up directly with L2.',
    'Target piece (with M); never execute this setup.'
  ][index];
}

for (const [index, item] of CORNER_SETUPS.entries()) {
  const face = item.face[0];
  messages[`data.case.${item.id}.name`] = `Corner ${item.letter} (${item.pos})`;
  messages[`data.case.${item.id}.category`] = `BLD corner · face ${face} (${speffzColors[face]})`;
  messages[`data.case.${item.id}.face`] = `${face} (${speffzColors[face]})`;
  messages[`data.case.${item.id}.pos`] = item.pos;
  messages[`data.case.${item.id}.note`] = [
    'Buffer piece (with E and R); never execute this setup.',
    'Move corner UBR to target P.',
    'One move to target P.',
    'Move the corner down, then place it on P.',
    'Orange sticker of buffer A (corner UBL).',
    'Half-turn F2 directly to P.',
    'Half-turn D2, then perform R.',
    'Half-turn D2 directly to P.',
    'Move down with F\', then align with D toward P.',
    'Half-turn F2, then perform D toward P.',
    'Same corner as P, oriented toward the green face.',
    'Quarter-turn D directly toward P.',
    'Quarter-turn R\' directly toward P.',
    'Half-turn R2 directly toward P.',
    'Quarter-turn R directly toward P.',
    'Direct target: no setup; perform the modified Y-perm directly.',
    'Bring the back-right corner to P.',
    'Blue sticker of buffer A (corner UBL).',
    'Align on the bottom, then move up with R.',
    'Bring BDR to target P.',
    'Quarter-turn F\' directly toward P.',
    'Same corner as P, oriented toward the yellow face.',
    'Half-turn D2, then perform F\'.',
    'Quarter-turn D, then perform F\'.'
  ][index];
}

Object.assign(messages, {
  'app.home.solver.title': 'Solver',
  'app.home.solver.description': 'Visual multi-size input (2x2 to 5x5)',
  'app.play.virtual.title': 'Virtual Simulation',
  'app.play.virtual.description': '3D virtual cubes from 2x2 to 5x5',
  'app.play.daily.title': 'Daily',
  'app.play.daily.description': '3 deterministic daily challenges',
  'smartCube.hub.description': 'Choose between live solving or reviewing your analytics.',
  'smartCube.hub.training.title': 'Training',
  'smartCube.hub.training.description': 'Live Bluetooth solving, 3D tracking, and CFOP timer',
  'smartCube.hub.analytics.title': 'Data Analytics',
  'smartCube.hub.analytics.short': 'Analytics',
  'smartCube.hub.analytics.description': 'History, advanced stats, trends, and 3D replays',
  'smartCube.analytics.backLabel': 'Analytics',
  'app.virtual.eyebrow': 'Virtual Simulation',
  'app.virtual.title': 'Choose a cube',
  'app.virtual.description': 'Solve an interactive 3D cube with keyboard or touch controls and random-state scrambles.',
  'app.daily.eyebrow': 'Daily Challenges',
  'app.daily.title': 'Daily Challenges',
  'app.daily.description': 'Three deterministic challenges generated from your local date.',
  'app.daily.back': 'Daily Challenges',
  'app.daily.comingSoonBadge': 'Coming in Phase 4',
  'app.daily.comingSoonTitle': 'Screen ready for the deterministic engine',
  'app.daily.scramble.tag': 'Timer & Smart-Cube',
  'app.daily.scramble.title': 'Daily Scramble',
  'app.daily.scramble.description': 'One daily 3x3 scramble tracking both your first attempt and best time.',
  'app.daily.scramble.rules': 'Solve today’s 3x3 scramble with the classic timer or GAN Smart Cube. Replay as many times as you like; first and best attempts are saved locally.',
  'app.daily.cross.tag': '3D Virtual & Smart-Cube',
  'app.daily.cross.title': 'Daily Cross',
  'app.daily.cross.description': 'Build the white cross in as few moves as possible.',
  'app.daily.cross.rules': 'Using the daily scramble, solve the white cross and compare your time and move count with the step-by-step optimal 3D cross.',
  'app.daily.fewest.tag': '3D Virtual Only',
  'app.daily.fewest.title': 'Daily Less Than X Moves',
  'app.daily.fewest.description': 'Hidden 3-to-6-move scramble to solve in X moves or fewer.',
  'app.daily.fewest.rules': 'The cube starts scrambled with the scramble hidden. Find a solution in at most X moves with unlimited retries.',
  'app.daily.loading': 'Generating today’s challenge…',
  'app.daily.loadError': 'Unable to generate today’s challenge.',
  'app.daily.action.reset': 'Reset',
  'app.daily.action.retry': 'Try again',
  'app.daily.mode.timer': 'Timer',
  'app.daily.mode.smartCube': 'Smart-Cube',
  'app.daily.mode.virtual': '3D Cube',
  'app.daily.source.timer': 'Timer',
  'app.daily.source.smartCube': 'Smart-Cube',
  'app.daily.status.completed': 'Completed',
  'app.daily.status.pending': 'Pending',
  'app.daily.menu.challengesHeading': 'Today’s challenges',
  'app.daily.menu.targetMeta': 'Target ≤ {{target}} HTM',
  'app.daily.menu.scrambleMeta': '{{count}} moves',
  'app.daily.menu.crossMeta': 'Optimal {{count}} HTM',
  'app.daily.menu.solvedBadge': 'Solved',
  'app.daily.calendar.title': 'Calendar & Streak',
  'app.daily.calendar.ruleHint': 'Complete at least 1 challenge to validate the day.',
  'app.daily.calendar.currentStreak': 'Current streak',
  'app.daily.calendar.bestStreak': 'Best streak',
  'app.daily.calendar.totalDays': 'Days completed',
  'app.daily.calendar.daysUnit': 'd',
  'app.daily.calendar.prevMonth': 'Previous month',
  'app.daily.calendar.nextMonth': 'Next month',
  'app.daily.calendar.completedDay': 'Day completed',
  'app.daily.calendar.pendingDay': 'Not completed',
  'app.daily.calendar.selectedDate': 'Summary for {{date}}',
  'app.daily.scramble.firstAttempt': '1st attempt',
  'app.daily.scramble.bestAttempt': 'Best attempt',
  'app.daily.scramble.attemptsCount': 'Attempts',
  'app.daily.scramble.noAttemptYet': 'No attempt yet',
  'app.daily.scramble.deltaImproved': '{{delta}} vs 1st',
  'app.daily.scramble.netPreview': '2D preview of the 3x3 scramble',
  'app.daily.scramble.timerAria': 'Daily Scramble timer area',
  'app.daily.scramble.readyHint': 'Release to start the timer',
  'app.daily.scramble.runningHint': 'Press any key or tap to stop',
  'app.daily.scramble.holdHint': 'Hold Space or touch to start',
  'app.daily.scramble.armSmartCube': 'Follow the guided scramble then solve',
  'app.daily.cross.bestMoves': 'Best HTM',
  'app.daily.cross.bestTime': 'Best time',
  'app.daily.cross.optimalTarget': 'Optimal cross',
  'app.daily.cross.movesHtm': '{{count}} HTM',
  'app.daily.cross.objective': 'Goal: white cross on U face (white on top)',
  'app.daily.cross.solvedBanner': 'White cross solved!',
  'app.daily.cross.solvedSummary': '{{time}} · {{htm}} HTM moves',
  'app.daily.cross.turnHint': 'Make a move on the U cross to start',
  'app.daily.cross.smartCubeHint': 'Scramble then solve only the white cross on top (U face)',
  'app.daily.fewest.targetBadge': 'Target ≤ {{target}} moves',
  'app.daily.fewest.liveHtm': '{{count}} HTM',
  'app.daily.fewest.bestHtm': 'Best',
  'app.daily.fewest.hiddenScrambleNotice': 'Hidden scramble — solve in {{target}} HTM moves or fewer',
  'app.daily.fewest.winTitle': 'Challenge completed!',
  'app.daily.fewest.winDesc': 'Solved in {{htm}} HTM (target ≤ {{target}}).',
  'app.daily.fewest.overTargetTitle': 'Cube solved in {{htm}} HTM moves',
  'app.daily.fewest.overTargetDesc': 'Target is ≤ {{target}} moves. Click Reset to try again.',
  'game.touchMode': 'Touch',
  'game.buttonsMode': 'Buttons',
  'app.algos.size.2x2.title': '2x2 Cube',
  'app.algos.size.2x2.description': 'Beginner method and Ortega (OLL / PBL)',
  'app.algos.size.3x3.title': '3x3 Cube',
  'app.algos.size.3x3.description': 'Beginner, full CFOP, and Old Pochmann Blind',
  'app.algos.size.4x4.title': '4x4 Cube',
  'app.algos.size.4x4.description': 'Beginner reduction and Yau method',
  'app.algos.size.5x5.title': '5x5 Cube',
  'app.algos.size.5x5.description': 'Professor reduction method',
  'app.solver.eyebrow': 'Multi-Size Solver',
  'app.solver.title': '3D Solver',
  'app.solver.description': 'Paint your 2x2 to 5x5 cube colors and follow the solution step by step.',
  'app.solver.sizeSelector': 'Select cube size',
  'settings.profile.title': 'Global profile backup',
  'settings.profile.desc': 'Export your full profile (settings, Smart-Cube solves, CFOP stats, Daily history, learned algos, virtual and timer sessions). Import merges without overwriting local data.',
  'settings.profile.exportJson': 'Export profile (.json)',
  'settings.profile.exportGz': 'Export compressed (.json.gz)',
  'settings.profile.import': 'Import & merge',
  'settings.profile.importLabel': 'Profile JSON file',
  'settings.profile.exportSuccess': 'Global profile exported.',
  'settings.profile.exportError': 'Failed to export profile.',
  'settings.profile.importSuccess': 'Merge complete: +{{smartCube}} Smart-Cube solves, +{{algos}} CFOP stats, {{daily}} Daily days, +{{learned}} learned algos.',
  'settings.profile.importError': 'Failed to import profile.',
  'algo.stats.heading': 'Smart-Cube statistics',
  'algo.stats.empty': 'No Smart-Cube data recorded for this case yet.',
  'algo.stats.fullSolveLabel': 'Full solve',
  'algo.stats.fullSolveShort': 'Solve',
  'algo.stats.fullSolveTitle': 'Statistics from full Smart-Cube solves',
  'algo.stats.quizLabel': 'Smart-Cube Quiz',
  'algo.stats.quizShort': 'Quiz',
  'algo.stats.quizTitle': 'Statistics from Smart-Cube Quiz',
  'algo.stats.avg': 'Avg.',
  'algo.stats.best': 'PB',
  'algo.stats.occurrences': '{{count}}×',
  'algo.stats.trials': '{{count}} trials',
  'algo.stats.noneYet': 'Not detected yet',
  'algo.stats.noneYetQuiz': 'No quiz trials yet',
  'smartCube.analysis.efficiencyTitle': 'Lookahead & Efficiency',
  'smartCube.analysis.recognitionShort': 'Rec.',
  'smartCube.analysis.executionShort': 'Exec.',
  'smartCube.analysis.ratio': 'Rec. ratio',
  'smartCube.analysis.inefficiencies': 'Cancelled / redundant moves',
  'smartCube.analysis.inefficienciesShort': 'ineff.',
  'smartCube.analysis.cancelled': 'cancelled',
  'smartCube.analysis.redundant': 'redundant',
  'smartCube.analysis.none': 'None',
  'smartCube.analysis.rotations': 'Rotations (x, y, z)',
  'smartCube.replay.pauseMarker': 'Pause',
  'smartCube.optimalCross.title': 'Optimal white cross',
  'smartCube.optimalCross.userCross': 'Your cross: {{count}} moves',
  'smartCube.optimalCross.optimalCount': 'Optimal: {{count}} moves',
  'smartCube.optimalCross.isOptimal': 'Optimal',
  'smartCube.optimalCross.computing': 'Computing optimal cross…',
  'smartCube.optimalCross.error': 'Unable to compute optimal cross.',
  'smartCube.hub.quiz.title': 'OLL / PLL Quiz',
  'smartCube.hub.quiz.short': 'Cube Quiz',
  'smartCube.hub.quiz.description': 'Neutral Kociemba scrambles, auto timer, and per-case stats',
  'quiz.filter.heading': 'Case selection',
  'quiz.filter.all': 'All',
  'quiz.filter.mastered': 'Mastered',
  'quiz.filter.unmastered': 'Unmastered',
  'quiz.filter.emptyPool': 'No cases match the selected filters.',
  'quiz.smartCube.start': 'Start ({{count}} cases)',
  'quiz.smartCube.changeFilters': 'Filters',
  'quiz.smartCube.applyScramble': 'Neutral scramble (from solved cube)',
  'quiz.smartCube.solveNow': 'Execute the case!',
  'quiz.smartCube.resetToSolvedHint': 'Finish solving the cube before starting the next neutral scramble.',
  'twoSidedPll.title': '2-Sided PLL Quiz',
  'twoSidedPll.backToPll': 'PLL',
  'twoSidedPll.modeMcq': 'QCM (4)',
  'twoSidedPll.modeGrid': 'Grid',
  'twoSidedPll.filters': 'Filters',
  'twoSidedPll.allPll': 'All PLLs (21)',
  'twoSidedPll.hint': 'Identify this PLL from just 2 adjacent side faces + U face.',
  'twoSidedPll.filterPlaceholder': 'Type a PLL name (e.g. T, Ua, Ga)...',
  'solver.modeLabel': 'Solving mode',
  'solver.mode.short': 'Short',
  'solver.mode.pedagogical': 'Pedagogical',
  'solver.mode.shortLabel': 'Short solution',
  'solver.mode.pedagogicalLabel': 'Pedagogical mode',
  'solver.hint.fixedCenters': 'The 6 fixed centers are locked. Click or tap each sticker to paint.',
  'solver.hint.freeCube': 'Click or tap each sticker to paint. Drag to rotate the cube.',
  'solver.view2d': '2D Net',
  'solver.net2d.aria': 'Unfolded 2D cube net',
  'solver.net2d.fixedCenter': 'fixed center',
  'solver.paletteTitle': 'Color palette',
  'solver.perColor': 'color',
  'solver.eraser': 'Eraser (Black)',
  'solver.color.U': 'White (U)',
  'solver.color.R': 'Red (R)',
  'solver.color.F': 'Green (F)',
  'solver.color.D': 'Yellow (D)',
  'solver.color.L': 'Orange (L)',
  'solver.color.B': 'Blue (B)',
  'solver.action.prefill': 'Pre-fill',
  'solver.action.scramble': 'Scramble',
  'solver.action.reset': 'Reset',
  'solver.action.solve': 'Solve',
  'solver.action.solving': 'Solving…',
  'solver.action.editInput': 'Edit input',
  'solver.validation.valid': 'Valid and solvable state.',
  'solver.movesUnit': 'moves',
  'solver.stagesTitle': 'Solution steps',
  'solver.alreadySolvedTitle': 'This cube is already solved!',
  'solver.alreadySolvedDesc': 'No moves needed.',
  'solver.stage.optimal': 'Optimal solution',
  'solver.stage.kociemba': 'Kociemba (3×3)',
  'solver.stage.face1': '1st face',
  'solver.stage.oll': 'OLL',
  'solver.stage.pbl': 'PBL',
  'solver.stage.cross': 'Cross',
  'solver.stage.f2l': 'F2L',
  'solver.stage.pll': 'PLL',
  'solver.stage.centers': 'Centers',
  'solver.stage.edges': 'Edges',
  'solver.stage.parity': 'Parity',
  'solver.stage.ollParity': 'OLL Parity',
  'solver.stage.pllParity': 'PLL Parity',
  'solver.stage.edgeParity': 'Edge Parity',
  'solver.error.incomplete': 'Incomplete input: {{count}} unpainted sticker(s).',
  'solver.error.colorCount': 'Invalid sticker count ({{expected}} expected per color): {{details}}.',
  'solver.error.invalidFixedCenters': 'Fixed centers are inconsistent with the color scheme.',
  'solver.error.invalidCorner': 'Impossible corner detected ({{slot}}).',
  'solver.error.duplicateCorner': 'Duplicate corner detected ({{slot}}).',
  'solver.error.cornerTwist': 'Invalid corner orientation parity (a corner is twisted).',
  'solver.error.invalidEdge': 'Impossible edge detected ({{slot}}).',
  'solver.error.duplicateEdge': 'Duplicate edge detected ({{slot}}).',
  'solver.error.edgeFlip': 'Invalid edge orientation parity (an edge is flipped).',
  'solver.error.permParity': 'Invalid permutation parity (corners/edges mismatch).',
  'solver.error.invalidCenters': 'Invalid 4×4 centers distribution (4 per color expected).',
  'solver.error.invalidXCenters': 'Invalid 5×5 X-centers distribution (4 per color expected).',
  'solver.error.invalidTCenters': 'Invalid 5×5 T-centers distribution (4 per color expected).',
  'solver.error.invalidWings': 'Inconsistent or duplicate wings.',
  'solver.error.generic': 'Invalid cube state.',
  'solver.error.solveFailed': 'Unable to compute the solution.'
});

export default messages;
