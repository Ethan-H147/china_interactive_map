# Turkish names

Turkey preserves Turkish dotted İ/i and dotless I/ı in displayed names, including İstanbul, İzmir, Isparta, Iğdır and Kadıköy. English, Turkish and bilingual map labels use the existing language control. Identical English and Turkish spellings appear once. ASCII spellings remain searchable.

The 12 statistical regions, 81 provinces, 973 districts and 82 city dots carry Turkish names and administrative terms. Province and district polygons retain their existing administrative meaning: İl, İlçe and Merkez ilçe. A municipality is a related government, not a replacement polygon type.

The [Türkiye Belediyeler Birliği directory](https://www.tbb.gov.tr/tr/buyuksehir-ve-il-belediyeleri), retrieved 19 October 2026, supplies municipal government names such as İstanbul Büyükşehir Belediyesi and Kadıköy Belediyesi. Each match uses the province code and locality name within that province. Nonmetropolitan province records identify the provincial capital municipality explicitly. Municipal names remain searchable. Province headers omit the related municipal government to avoid presenting the capital municipality as another name for the province; district and city details retain their municipal names. They do not imply new municipal boundary geometry.

Retained source HTML and its SHA-256 manifest are in `scripts/name-sources/turkey/`. Existing retained OpenStreetMap Turkish names supply the geographic spellings; HGM/OCHA administrative geometry and statistical values are unchanged. `dist/data/europe/turkey/regional-names.json` records provenance and coverage.

Run `npm run build:turkey-names` to refresh the metadata from the retained sources. The main Europe and settlement builders also run this step. Run `npm run test:turkey-names` to validate casing, search aliases, source checksums, province/district types, label languages, saved views and desktop/mobile detail panels.

## Settlement audit

The atlas keeps one point per reconciled named place and the original 82 city identifiers. The nationwide November 2026 HOT extract supplies city, town, village and hamlet features. Duplicate mapped areas and points share a selection. District boundaries distinguish namesakes. The 2025 TurkiyeAPI village and belde directories verify registered names and ranks. GeoNames, residential footprints, the September 2026 OSM administrative extract and district-qualified article coordinates supply additional position evidence. All 18,183 village IDs and 404 belde IDs in the 2025 directory have distinct map destinations. The audit records exclusions and district discrepancies. Çeşmebaşı (Batman), Didi (Çamlıhemşin) and Güllük (Alaca) use approximate village locations.

Run `npm run build:turkey-places` to rebuild only Türkiye from the retained audit and `npm run test:turkey-places` to check every point and exercise the map. To reproduce source reconciliation, run `python scripts/fetch-turkey-places.py HOT.zip TR.zip INPUTS OUTPUT.gz` with Shapely 2. INPUTS contains the 2025 TurkiyeAPI villages, municipalities and districts JSON files, the OSM admin-tr.csv export and the reviewed wikipedia.json, directory-coordinates.json and second-directory.json lookups (also retained in OUTPUT.gz). The audit retains original OSM IDs, merged identities, excluded features, registry links and unresolved registry rows.

Sources include the [HOT country extract](https://data.humdata.org/dataset/hotosm_tur_populated_places), [GeoNames country files](https://download.geonames.org/export/dump/), [TurkiyeAPI 2025 directories](https://github.com/ubeydeozdmr/turkiye-api/tree/main/datasets/2025) and the [dated OSM administrative extract](https://github.com/osadikoglu/turkey-admin-units-osm/releases/tag/osm-2026-09-13).
