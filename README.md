Rubik 3x3 Solver (Android)
Native Android app built with Kotlin and Jetpack Compose (Material 3), synced with the Phnhh8/Rubik-web-open-source project.
Features
10 Supported Twisty Puzzles: 2x2 Cube, 3x3 Cube, 4x4 Cube, 5x5 Cube, 6x6 Cube, 7x7 Cube, Ghost Cube, Pyraminx, Megaminx, and Helicopter Cube.
Native 3D Interactive Viewport: Built with Jetpack Compose Canvas, featuring touch orbit, tap-to-paint hit-testing, Florian-style rounded beveled tiles, magnetic-detent slice turn animations, turn direction arrows, face labels, camera presets (Iso, Front, Back), and cutaway Magnet View for NxN cubes.
Interactive 2D Color Net & Palette: Live sticker counts, color eraser, locked anchor/center indicators, and tap/drag painting for all 10 puzzles.
Offline Exact Solver Engine: Uses the bundled offline solver bundle (app/src/main/assets/puzzle_engine.js) running locally in a zero-network isolated renderer with physical solvability validation (corner twist, edge flip, permutation & parity checks) and phased solutions.
Step-by-Step Solution Player: Progress bar, clickable phase chips, active move banner with direction hints, transport controls (Restart, Prev, Autoplay/Pause/Replay, Next, End), speed slider (0.5x–3.0x), and scrollable move chips.
Manual Turns Dock: Outer, 2-wide, 3-wide, and inner slice toggles for big cubes, 72°/144° toggle for Megaminx, Pyraminx layers & tips, and 12 edge moves for Helicopter Cube.
Patterns, Notation & Guide Tabs: Classic patterns applied straight to the 3D puzzle, interactive WCA notation previews, and a 3-step guide.
Synthesized Magnetic Audio: Real-time PCM snap-clack sound effects via Android AudioTrack.
Build APK (GitHub Actions)
Installable APK (no secrets required): Push to main/master or run Actions → Build Installable APK (Free) to download RubikSolver3D.apk from the rubik-solver-apk artifact.
Signed Release AAB & APK: Configure the 4 keystore secrets (ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD) and manually run Actions → Build Signed Release AAB.
