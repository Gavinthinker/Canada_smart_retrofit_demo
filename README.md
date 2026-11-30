# Canadian Residential UBEM Platform — demonstration

An interactive platform for exploring Canadian single-detached housing archetypes and the energy
performance of residential buildings, from a national archetype atlas down to individual houses.

**Live demonstration:** link added once GitHub Pages is enabled  <!-- replace with https://<organization>.github.io/<repository>/ -->

![National archetype atlas](screenshots/national_atlas.png)

## Main features

- **National archetype atlas**: 138 single-detached archetypes across nine Canadian regions, with their representative houses and linked EnerGuide source records (downloadable).
- **Montréal community study**: precomputed physical simulations of 851 houses, mapped in 3D by annual or monthly energy use intensity, with per-house uncertainty ranges and inferred envelope properties.
- **Building analysis**: monthly energy profile, energy by fuel, inferred envelope and heating system, and retrofit screening for any study house.

| Montréal study | Building analysis |
| --- | --- |
| ![Montréal study](screenshots/montreal_study.png) | ![Building analysis](screenshots/building_analysis.png) |

## Repository scope

This repository contains the deployed demonstration: a static website and its approved data. The original computational framework (archetype generation, building classification, physical simulation and calibration) is maintained separately and is not included. Access may be provided to authorized collaborators on request, subject to applicable intellectual property policies and research agreements.

Results shown are uncalibrated model predictions; ranges (P10–P90) describe model uncertainty, not measurements.

## Development and research contributions

Developed by Wei Zhou as part of doctoral research in Building Engineering, Building, Civil and Environmental Engineering, Concordia University. See [AUTHORS.md](AUTHORS.md).

## Citation

If you use this platform, its archetypes or results, please cite the associated publications
(see also [CITATION.cff](CITATION.cff)):

1. Wei Zhou, Navid Shirzadi,et al.,Progressive filtering and cluster-localized calibration for customized UBEM,Energy and Buildings,Volume 372,2026,118250,ISSN 0378-7788,
https://doi.org/10.1016/j.enbuild.2026.118250.

## Documentation

- [User guide](docs/user_guide.md)
- [Data sources](docs/data_sources.md)
- [Terms of use](TERMS_OF_USE.md) · [Changelog](CHANGELOG.md)

## Running locally

The site needs no build step; serve the folder with any static web server:

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

Opening `index.html` directly from disk does not work, because browsers block data loading from local files.

## Contact

Wei Zhou, Building, Civil and Environmental Engineering, Concordia University · wei.zhou@mail.concordia.ca
