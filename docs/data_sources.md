# Data sources

| Data | Source | Used for |
| --- | --- | --- |
| EnerGuide home evaluations | Natural Resources Canada | Archetype training records and linked donor records (`data/atlas/donors/`) |
| CWEC 2020 typical-year weather | Environment and Climate Change Canada | Energy simulations of the Montréal study |
| Montréal property assessment roll and building footprints | Ville de Montréal open data | Study house geometry, construction year and storeys |
| Province and territory boundaries | Natural Earth | National map |
| OpenStudio-HPXML v1.12.0, EnergyPlus | NREL, U.S. DOE | Physical building energy simulations |
| Base map tiles | © OpenStreetMap contributors | Montréal and building maps |

## Files in `data/`

| File | Content |
| --- | --- |
| `atlas/regions.json` | Nine regions: target city, method, numbers of archetypes and training records |
| `atlas/representatives.json` | 138 representative archetypes and their properties |
| `atlas/donors/<REGION>.csv` | EnerGuide training records per region, with their archetype group (`Cluster`) |
| `atlas/provinces.geojson` | Province and territory boundaries |
| `montreal/houses.geojson` | 851 study houses: footprint, annual and monthly EUI (median), P10–P90 ranges, inferred envelope |
| `montreal/details.json` | Per house: annual and monthly energy by fuel (mean, P10, median, P90), heating-system probabilities |

All building-level values are model predictions, not measurements. Data remain subject to the licences of their
original providers.
