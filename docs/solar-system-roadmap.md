# PJMC Space Explorer roadmap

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
