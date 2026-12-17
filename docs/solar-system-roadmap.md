# PJMC Space Explorer roadmap

The first play-through is designed for children aged 10–12. Orbital data is optional for learners who want to explore the mathematics in more detail.

## Implementation and verification

The Solar System view now supports zoom before selection, planet framing and four on-demand 4K maps. The planet panel holds Compare and the Mars surface entry. The existing flight chooser includes a Science Missions tab with six simulations, an optional three-stage Mars campaign and device-local progress. High-resolution planet maps include their source and licence in the texture attribution file.

Desktop Chromium and mobile touch emulation are used for development checks. Release acceptance also includes an actual Android WebView, its authenticated dashboard, and the deployed asset URLs.

## Part 1 — Spacecraft branding and camera

- Place PJMC lettering on the upper hull behind the cockpit and add a smaller rear mark between the engines.
- Set the initial exterior camera angle so the upper lettering is visible when the spacecraft opens. Check rear flight view and camera reset.

## Part 2 — Indian tricolour

- Mount a small 3D flag above the rear thrusters. Drive the cloth motion from actual flight speed, with stronger motion at the trailing edge during boost.
- Keep the three stripes and Ashoka Chakra legible in the exterior camera.

## Part 3 — Solar System improvements

- Label simulated time clearly when the clock is paused or accelerated.
- Use real frame timing for automatic graphics quality and bounded frame time for simulation updates.
- Cover the Solar System and Flight interfaces in Hindi, English and Maithili.

## Part 3A — Solar System zoom and planet detail

Use NASA Eyes as an interaction reference for planet selection, orbiting, and scroll or pinch zoom. The live NASA viewer's minimum camera distance was not verified.

- **Zoom before selecting a planet.** Reproduce the report in overview and Free Cam from a fresh load, on desktop with the wheel and on Android WebView with pinch. The current OrbitControls instance is attached to the canvas even without a selected body. Check whether HUD hit areas, the embedding page or camera transition state intercepts gestures. Also check the zoom target: in the default overview it is at the system center, so zoom can move the camera without enlarging the off-center planet the student intended to inspect. Support zoom toward the cursor or pinch midpoint on the visible scene, including empty space. Keep rotation and selection usable and ignore gestures over interactive HUD controls.
- **Tap to frame the whole planet.** Fit the globe and its rings to the available viewport using camera field of view and aspect ratio. Verify portrait and landscape, the info panel, and both Visualization and True Scale.
- **Pinch or scroll for a close-up.** Keep the planet centered after selection. Replace the general 1.5-radius stop with a surface-safe close-up distance that accounts for camera clipping and the body's visible layers. Test Earth clouds, Saturn rings and small moons. Make Mars Surface an explicit action so that zoom can inspect Mars without entering its terrain view.
- **Check planet texture quality before increasing resolution.** Verify which 2K maps actually load on GitHub Pages and the embedded app. Record the dimensions and whether an alternate image or procedural texture is rendered. Check graphics tier, render pixel ratio, filtering, lighting and layer alignment. Start with Earth, Mars, Jupiter and Saturn. If verified 2K maps are still soft at the intended zoom, consider loading higher-resolution maps for the focused body on supported devices.
- **Acceptance checks.** Verify that pinch works before the first tap, after releasing focus and after leaving Mars Surface. Check that zoom follows the gesture without jumping to Flight or a different planet. Compare near and far screenshots on an Android WebView and desktop, including a low-end quality tier.

## Later — Compare planets

Add a Compare action in the planet information panel. Let students select any two of the eight planets and display equatorial diameter in km, length of day in hours, and reference distance from the Sun in million km. Show the values side by side on mobile and desktop, with a source link beneath the comparison.

Reuse the planet IDs and display metadata from [celestialBodies.js](../src/data/celestialBodies.js). Bundle a small reference dataset verified against the [NASA NSSDC Planetary Fact Sheet — Metric](https://nssdc.gsfc.nasa.gov/planetary/factsheet/index.html) so opening the comparison requires no NASA network request. Use NASA's Length of Day column rather than the rotation period used for 3D animation. Use reference orbital distances for the comparison and label them accordingly.

| Planet | Equatorial diameter (km) | Length of day (h) | Distance from Sun (million km) |
| --- | ---: | ---: | ---: |
| Earth | 12,756 | 24.0 | 149.6 |
| Mars | 6,792 | 24.7 | 228.0 |
| Jupiter | 142,984 | 9.9 | 778.5 |

Check the values against the source, verify number formatting and labels in all three languages, and test switching either planet on a narrow Android WebView.

## Later — Mars Launch Challenge (classes 10–12)

Add a short mission to Space Explorer using the existing spacecraft, planetary views and time controls. Start with a top-down Sun–Earth–Mars view. Students scrub a launch date, predict whether Mars will be in reach and launch the PJMC spacecraft on a simplified transfer orbit. Keep the previous attempt visible so students can compare two paths, simulated flight time and closest approach to Mars. Give early or late arrival feedback so students can adjust the date and retry.

- **Class 10:** Start with the date slider and show the Earth–Mars angle after the first attempt.
- **Classes 11–12:** Reveal the transfer ellipse, launch angle and the link between orbital period and semi-major axis. Explain the travel time with Kepler’s third law.
- **Model:** Use a simplified, coplanar Hohmann transfer for the first version. NASA JPL's classroom example gives about 259 days of travel and an initial angle of about 44°, with Mars ahead of Earth. Verify that the ideal starting angle produces an encounter and that earlier and later launches miss. Label all results as classroom simulation estimates.
- **Mission card:** After the challenge, unlock an ISRO Mangalyaan timeline showing the launch on 5 November 2013 and Mars orbit insertion on 24 September 2014.
- **Mobile and language:** Test the date slider, launch, replay and comparison on Android WebView in Hindi, English and Maithili.

Sources: [NASA JPL — Calculating Launch Windows](https://www.jpl.nasa.gov/edu/resources/lesson-plan/lets-go-to-mars-calculating-launch-windows/) · [ISRO — Mars Orbiter Mission FAQ](https://www.isro.gov.in/ISRO_EN/FAQ_MarsOrbiterMission.html)

## Later — Science mission types (classes 10–12)

List these in the mission chooser. Link Mars Launch Challenge, Mars Landing and Mars Rover in campaign order. Keep each playable independently from the chooser. Use the existing joystick, Speed + and Brake for piloted stages where they fit, and introduce mission-specific controls only in the applicable stage.

| Mission | Mobile controls | Desktop controls | HUD and completion |
| --- | --- | --- | --- |
| Mars Launch Challenge | Launch date slider with day-step buttons, Launch, Pause/Resume and Replay. | Focusable slider with arrow-key adjustment, keyboard-operable Launch, playback and replay buttons. | Show simulated date, Earth–Mars angle after the first try, closest approach and two flight trails. A successful attempt reaches Mars within the teaching model's encounter threshold. |
| Mars Landing | Tap a site on the map, then use the landing stick for lateral steering and separate descent controls. | Select a site through the map or keyboard-accessible site list. Use arrows for lateral steering and dedicated keys plus on-screen buttons for descent. | Show altitude, descent speed, lateral drift and landing zone. Complete on touchdown within the chosen zone and safe speed limits. Allow retry from the start of descent. |
| SpaDeX Docking | Existing flight controls during approach. In final approach, switch to small translation nudges, rotation nudges and Brake/Hold. | Existing flight bindings during approach. In final approach, use distinct keys for translation and orientation, with an on-screen legend and the same clickable controls. | Show port distance, relative closing speed and angular error. Dock when both ports are aligned and the approach is slow and centered. Retry from a nearby safe position. |
| Mars Rover Command Relay | Tap command tiles, reorder with visible up/down buttons, then Send or Reset. | Use focus, arrow keys and keyboard-operable Add, Move and Send buttons. | Show the command queue, compressed signal delay and rover position. Complete when the assigned rock is scanned. After a failed run, show the first blocked command and allow edits to the queue. |
| Europa Survey | Reuse flight steering, Speed + and Brake. Use Camera and Radar buttons, with a scan action inside the flyby window. | Reuse flight bindings. Give Camera, Radar and Scan distinct bindings and clickable equivalents. | Show altitude, current survey region and coverage for each instrument. Finish by surveying the required regions and choosing one for follow-up based on the collected data. |
| Space Debris Capture | Reuse flight controls to approach. Near the object, use gentle translation and rotation controls to keep pace, then tap Capture. | Use the same precision translation and orientation bindings as docking, with a dedicated Capture action. | Show range, relative closing speed, rotation mismatch and capture readiness. Complete only when the object is in reach and its motion is sufficiently matched. Retry from a safe distance. |

Reuse the precision controls shared by SpaDeX and Space Debris Capture. Keep look controls and flight inputs distinct on touch screens, and check that the joystick and the action button work together. Clear held inputs when pausing, changing control modes, or returning from the background. Display a short control guide for each stage in Hindi, English and Maithili. Verify touch and keyboard controls, successful and failed attempts, retries and narrow-screen HUD on Android WebView.

**Suggested build order:** SpaDeX first to establish precision flight controls, then Space Debris Capture. Develop Mars Landing and Mars Rover as follow-ups to Mars Launch. Add Europa Survey after the flyby and instrument HUD is ready.

### Mission references

- [NASA — Analyzing Proposed Mars Landing Sites](https://www.nasa.gov/stem-content/data-science-learning-analyzing-proposed-mars-landing-sites/)
- [ISRO — SpaDeX Mission](https://new1.isro.gov.in/mission_SpaDeX.html)
- [NASA — Mission to Mars Student Challenge](https://www.jpl.nasa.gov/edu/resources/collection/mission-to-mars-student-challenge/)
- [NASA — Communication Delays for Crewed Mars Missions](https://ntrs.nasa.gov/citations/20220013418)
- [NASA — Europa Clipper Mission Overview](https://science.nasa.gov/mission/europa-clipper/mission-overview/)
- [ESA — ClearSpace-1](https://www.esa.int/articles/about-us/directorates/operations/space-safety/clearspace/esa-advances-clearspace-1-development)

## Flight camera, solar safety and Control Centre

- In exterior flight, pinch the sky or scroll the mouse wheel. Drag with one finger to look around and double tap to restore the chase distance. Cockpit view keeps a fixed field of view. The wide camera rises above the orbital plane and shows PJMC-01, its course and the next objective.
- Camera range is an illustrative local distance at 20 metres per game unit. The altitude above the Sun is calculated separately from the model's fractional solar radius. The planets, orbital spacing and spacecraft use different scales. These readings are for the game and cannot predict real spacecraft temperatures or safe distances.
- At 25%, 50%, 80% and 100% heat, warnings and an arrow guide the pilot away from the Sun. The pilot controls steering, throttle and brakes throughout. Continued exposure at 100% heat damages the hull. Damage stops as soon as the pilot leaves the hot zone. Warnings remain visible with the meters hidden or the sound muted.
- Open Flight Control Centre from the sliders button or Pause. Edit layout by dragging or pinching a control, then choose Done. Each orientation has its own positions. Test flight runs a separate practice scene with the draft controls. Save applies the changes. Closing without saving discards them. Resume explicitly continues the mission.
- Pilot settings and the custom preset are local to the current student or guest on this device. Resetting preferences leaves mission records, unlocked skins and the passport alone. Battery saver caps flight at 30 FPS and reduces effects.

### Verification on a device

1. In the Moon mission, hold speed and steer simultaneously. Pinch only on the sky and check that the mission timer continues. Verify the pause button and both routes to settings in each orientation.
2. Drag, resize and undo a control. Switch between Hindi, English and Maithili and test light and dark appearance. Test the draft, cancel it, then save it. Check retention after reopening for the same student and isolation after switching accounts.
3. Approach the Sun in free flight with sound muted and heat meters hidden. Check each warning and the outward arrow. Hold course at 100% heat and verify that health falls while steering and throttle still respond. Turn away to stop damage and cool down. On another run, stay until health reaches zero and verify checkpoint recovery.
4. Leave flight and check that ordinary dashboard zoom, quality, stars and solar effects return. Confirm vibration behaviour on supported Android WebViews.
