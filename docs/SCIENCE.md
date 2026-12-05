# Science models and assumptions

## Optics ray model (`assets/js/sims/optics.js`)

- Geometric optics: one narrow ray of a single colour travels in straight lines between surfaces.
- Positions are in millimetres on the drawing board; angles are in degrees from the **normal**.
- **Plane mirror:** reflection happens at the silvered surface, which stands on the pencil mirror line.
  The reflected direction is d − 2(d·n)n, so the angle of reflection equals the angle of incidence exactly.
  The glass in front of the silvering is treated as thin (no refraction through it). Light reaching the
  painted back of the mirror is absorbed.
- **Rectangular block** (glass n = 1.50, perspex n = 1.49): Snell's law n₁ sin θ₁ = n₂ sin θ₂ at each face.
  If sin θ₂ would exceed 1, the ray is totally internally reflected. Weak partial reflections are not drawn.
- A ray is followed for up to 24 surfaces, then until it leaves the bench.

## Laws of Reflection measurements (`assets/js/sims/reflection.js`)

- The model angles are exact. Readings shown and recorded are rounded to the protractor precision
  (1° by default, 0.5° optional), like reading a real protractor.
- "Realistic reading errors" adds a random error of up to ±0.6 of the precision before rounding, so
  students see scatter and use a line of best fit.
- Analysis: mean and largest |i − r|, and a least-squares line r = m·i + c. The law is reported as verified
  when every |i − r| ≤ 1.5° and the gradient is within 0.05 of 1, with at least three different angles.
- Hand-entered readings must be between 0° and 90°.

## Pin method (`assets/js/sims/sighting.js`, `assets/js/lab/sight.js`)

- The eye sits on a circle of radius 300 mm around the glass. For each pin the model traces rays backwards
  from the eye (with the same ray model as above) and finds, by bisection, the bearing at which the pin is
  seen through the glass. That bearing is where the image is drawn; the part of a pin above the glass is drawn
  at its direct bearing, so pins behind the glass look broken.
- Images "line up" when their bearings differ by less than 0.08°.
- Readings are measured from the student's own lines and pins, never from the true ray: the normal must be
  within 1.5° of 90° to the face, the incident and emergent lines must pass within 1.2 mm of N and of the pins,
  and pins must be at least 3.8 cm apart (WAEC asks for about 4 cm).
- Prism: D is the angle between the incident ray and the emergent ray produced back to Z. Results fit a
  parabola near the lowest points to find Dm, and n = sin((A + Dm)/2) / sin(A/2) with A = 60°.

## Worked values used as tests

| Case | Expected | Model |
|---|---|---|
| Reflection, i = 20°, 45°, 70° | r = 20°, 45°, 70° | exact |
| Mirror turned 10° | reflected ray turns 20° | exact |
| Air → glass (1.50), i = 30° | r = 19.5° | 19.47° |
| Glass → air critical angle | 41.8° | TIR at 45°, none at 40° |
| Pin method through a block (n = 1.50), i = 20°, 40°, 60° | r = 13.2°, 25.4°, 35.3° | within 0.3° |
| 60° prism, n = 1.50 | Dm = 37.2° | within 0.2° |
