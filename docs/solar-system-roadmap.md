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
