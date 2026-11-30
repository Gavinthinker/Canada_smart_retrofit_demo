# User guide

## Canadian Archetypes

- The map shades each province or territory by its number of archetypes (or by training sample size).
  Click a province, or choose it in **Province or territory**, to filter the catalogue.
- The **representative catalogue** lists every archetype with its construction year, floor area, storeys,
  insulation levels (RSI), airtightness (ACH50), heating fuel and system, and number of linked donors.
- Click a row to see the representative house and its **linked EnerGuide donor records**: the real evaluated houses
  that share its group. **Download** exports them as CSV.

## Montréal Study

- 851 single-detached houses, each simulated as an ensemble of models (OpenStudio-HPXML / EnergyPlus).
- **Colour by** total site or electricity energy use intensity; move **Period** to show a single month.
  Colour limits stay fixed across months so months can be compared.
- **View** switches between 3D massing and a flat map. Ctrl-drag to rotate and tilt.
- Click a house for its results, then **Open house analysis**.

## Building Analysis

- Search a study house by street name or number.
- The page shows the median prediction and its P10–P90 range, monthly profile, energy by fuel, inferred envelope
  and heating-system probabilities.
- **Calibrate with your annual bills**: enter one calendar year of electricity (and any other fuel, in kWh-equivalent),
  or press **Fill example bills**, then **Calibrate**. The models that match the bills gain weight; the page shows
  before/after predictions, the bias against each bill and the calibrated monthly profile. Bills stay in the browser.
  In this demonstration the precomputed typical-year models are reweighted; the full platform first re-simulates them
  with the confirmed heating system and the bill year's weather.
- **Retrofit screening** applies fixed savings assumptions to the predicted energy use. Adjust costs, energy price,
  carbon intensity, discount rate and period to compare packages. After calibration, choose the calibrated or initial
  prediction as the starting point.

