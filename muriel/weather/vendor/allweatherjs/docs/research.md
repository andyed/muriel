# Research notes

This is a guide to the design choices in the source. It separates the equations, the real-time approximations and the systems we used as visual references. None of the linked projects is a runtime dependency.

## Air and light

[Sébastien Hillaire, A Scalable and Production Ready Sky and Atmosphere Rendering Technique (2020)](https://doi.org/10.1111/cgf.14050) describes a production atmosphere and gives the Earth parameters. [Our air integrator](../src/weather/solar-air.js) uses those spectral coefficients, a 6,360 km radius, a 100 km upper boundary, two exponential profiles and an ozone layer. It integrates transmittance to the sun and **single scattering** to an observer on the ground. Rays that hit the planet receive zero direct light.

The worker samples a 40 × 45 × 16 table indexed by view elevation, solar elevation and relative azimuth. Cube-root encoding preserves faint twilight in RGBA8. More samples go near the horizon and the forward lobe. [The test](../test/air.test.mjs) compares 1,155 channel values to a denser quadrature of the same model. That checks the approximation at grid points. It does not measure agreement with photographs.

[The sky shader](../src/clouds/light.js) adds a diffuse fill, solar disk, aureole and high ice veil. A separate table gives direct beam colour. By default the sky has no multiple-scattering solver or altitude-dependent view. Neither mode has a spectral camera model. [The fitted sky model by Wilkie et al. (2021)](https://cgg.mff.cuni.cz/publications/skymodel-2021/) is useful for comparisons across twilight and viewing direction. This package has no fitted sky data.

The optional [atmosphere](../src/weather/atmosphere.js) follows Hillaire's method with two static tables: transmittance (256 × 64) and all higher orders of scattering (32 × 32). The transmittance table uses the coordinates of [Bruneton and Neyret's model](https://github.com/ebruneton/precomputed_atmospheric_scattering). No code or data was copied from either. Bruneton's four-dimensional table was not used: it is larger, and Hillaire's tables allow any height. The sky pass integrates each ray directly, so it keeps the azimuth and the Earth's shadow. A comparison with an explicit second order in the same medium gave a ratio of all higher orders to the second of 0.7 to 1.6 down to a solar sine of −0.03. At −0.07 it rose to between 1.1 and 3.4, so deep twilight is probably too bright. Three wavelengths instead of a spectrum also make the twilight more purple than it should be.

The camera volume, the single read at a cloud's mean distance and the second phase lobe follow [Physically Based Sky, Atmosphere and Cloud Rendering in Frostbite (2016)](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016-pbs-frostbite-sky-clouds-new.pdf). Only the methods were used.

The surface helper in [air.js](../src/air.js) integrates exponential layers over a finite segment. It handles rays in both directions and takes the analytic horizontal limit. The cloud shell uses a smaller effective radius to shorten the optical path on a local game map. Shadow distance, cloud size and formation height are artistic controls in this model.

## Clouds and precipitation

The [Nubis, Evolved presentation](https://www.guerrilla-games.com/read/nubis-evolved) is a useful reference for authoring coverage, shaping a cloud bank and keeping motion readable at different scales. Here a repeatable weather field drives column lift, convection, the low stratus deck and falling rain. Independent frequencies in a periodic 3D texture shape the interior and erode edges. The [view march](../src/clouds/march.js) and [sun-space shadow pass](../src/clouds/shadows.js) call the same [density function](../src/clouds/density.js).

The light march uses increasing step lengths, an early exit and a weighted sum of three attenuation lobes. This approximates the appearance of repeated scattering. [Nubis³](https://www.guerrilla-games.com/read/nubis-cubed) describes a different approach with voxel cloud assets and compressed distance fields for fly-through views. Those assets and acceleration structures are outside this renderer.

The procedural examples [Cloud Surfing](https://github.com/Aureliengmz/cloud-surfing), [Cloud Lab](https://github.com/lovisdotio/cloud-lab) and [SmartCore](https://github.com/SamG-Coder/SmartCore) informed the visual checks for leaning towers, drift between layers and weather fronts. The volume, weather grid, landscape and textures in this repository are generated locally.

[Kinga Aszyk, Hybrid Weather Simulation System for Real-Time Rendering (CESCG 2026)](https://cescg.org/cescg_submission/hybrid-weather-simulation-system-for-real-time-rendering/) discusses state transitions conditioned on weather. Our [forecast](../src/weather/forecast.js) is a small seeded transition rule with seasonal probabilities and local solar hours. Wind displacement is integrated analytically during transitions. There is no trained pressure model or fluid simulation.

## Lightning and cloud light

Theodore Kim and Ming C. Lin describe a branching discharge and the optical broadening of a narrow channel in [Physically Based Animation and Rendering of Lightning, section 5](https://mat.ucsb.edu/Publications/tkim_lightning.pdf#page=5). Here [seeded paths](../src/weather/channel.js) use displaced midpoints. The [renderer](../src/lightning.js) approximates scattering with overlapping, depth-tested profiles in a single mesh. It does not solve an electric potential field or convolve the image with a measured scattering kernel.

Andrew Schneider's [GDC talk on volumetric superstorms, slide 93](https://media.gdcvault.com/GDC%2B2022/Speaker%2BSlides/TheReal-timeVolumetricSuperstormsOfHorizonForbiddenWest_Schneider_Andrew.pdf#page=93) separates a stable cloud mask from the flash animation. The [cloud march](../src/clouds/march.js) evaluates a world-space mask at occupied samples and modulates it with the return pulses and slower afterglow. No extra light volume is stored.

## Tornado

The [Supercell](https://patch.gg/blendi/supercell) demo by Blendi motivated this module, and its model notes pointed to the approach: derive the visible funnel from pressure and moisture instead of modelling its shape. The [implementation](../src/weather/vortex.js) is independent and contains no code or assets from it. The mean rotation follows a Vatistas profile with exponent 2. Cyclostrophic balance gives a pressure deficit of `rho V² atan(1/q²)` at `q` radii from the axis. Where it exceeds the lift that rising air still needs to saturate, the [ray march](../src/tornado.js) draws cloud. Moisture scales that lift directly. There is no thermodynamic parcel model. The near-surface inflow, the rising ring, the limit on the funnel's width, the dust and the debris paths are artistic approximations, and the wind field does not conserve volume.

## What we compare in motion

- The [2019 SIGGRAPH course on an integrated atmospheric world](https://advances.realtimerendering.com/s2019/) discusses consistency between the view, reflections and illumination. Check that the shadow travels with the bank, that reflections sample the current sky and that the light direction agrees with the disk. Applications can use the current screen sky and a projected shadow field. A full sky irradiance probe grid remains application work.
- [Naughty Dog's SIGGRAPH 2020 talks](https://www.naughtydog.com/blog/naughty_dog_at_siggraph_2020) discuss fog composition and overcast lighting. Check tree silhouettes against a valley, shadow detail under heavy clouds and a transparent surface at its own depth. AllWeatherJS provides finite-path air and shadow helpers. A view-space froxel lighting grid, baked indirect lighting and transparent-material integration belong to the host.
- [Gabor Fields (SIGGRAPH 2026)](https://s2026.conference-schedule.org/presentation/?id=papers_1123&sess=sess134) motivates testing volume detail as the projected footprint changes. This implementation uses a prefiltered periodic volume and estimates the mip level from pixel footprint and nominal ray spacing. It has no Gabor density representation.
- [Environmental Volumetric Neural Shading of Clouds for Real-Time Rendering (HPG 2026)](https://www.diva-portal.org/smash/get/diva2%3A2091314/FULLTEXT01.pdf) is a reference for lighting under a changing environment. The present solver evaluates explicit light rays and requires no neural network weights.
- The [Smolder presentation in the SIGGRAPH 2026 real-time rendering course](https://www.advances.realtimerendering.com/s2026/) is a reference for how local volumetric effects interact with a scene's common lighting. The current precipitation uses instanced drops, flakes and impacts. There is no simulated smoke volume.

For regressions, compare a moving render to a fresh render at the same final pose and weather time. Also keep a truly stationary frame, a jump in camera or time, low sun, dark overcast, snow and a second observer. A convincing still can hide history trails, unstable texture filtering and lighting discontinuities.
