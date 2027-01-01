# Native historical snapshots

Canada, Russia, the United States and the United Kingdom share
`dist/historical-vector-renderer.mjs`. Each chronology swaps the existing first
source to native vector tiles and reuses the same four map layers. Leaving
history restores the three modern source definitions, layer definitions and
international-border visibility. No historical overlay layer is added.

The division picker, search and map clicks use the selected year’s units.
A US territory or foreign holding opens its own historical card even when it
spans multiple modern states. Changing the year follows the selected cell.
US elections use a separate renderer and retain their state results.

The build adapter reads the retained geometry, including the US coastal display
(already containing Alaska and the Upper Peninsula), Canadian Rupert's Land,
and all 17 UK physical-coast packages. The [UK preparation step](uk-history.md)
reconciles local borders and dates before tiling. This includes transfers in
Malaya, Borneo, New Zealand, southern Africa, the Anglo-Egyptian Sudan,
the Himalayan foothills and the Canadian Arctic. Where two pieces now
have the same owner in every year, the compiler can dissolve their old
cut after verifying that the shared exterior has exactly the same edges.
Neutral land and water corrections are features in the same tiled source and
fill layers. Water uses the current background color; detailed coast coverage
prevents the modern context renderer from loading a duplicate coastline.

In the UK view, neutral land covers the water mask. Historical land draws
last, with inactive units transparent unless they supply the physical backdrop.
This lets different dates share the same space without hiding active features.

All dates use one immutable partition. Date changes update MapLibre feature
state for cells whose shade changes and edges whose visibility changes.
The fill layers share one palette for the entire timeline. The selection
follows its dated owner. Large hover groups use
only cells in loaded tiles until the next camera movement or source update.

Canada's build groups faces by their sequence of owners across every date.
Islands and mainland polygons keep their individual paths. Of 607 distinct
sequences, one has no historical division on any date, leaving 606 drawable
IDs. The 1,384 edge groups each separate one pair of IDs. Only edges with
two different assigned owners draw as interior lines. Selection also uses
the outer edges. Federal ridings retain their separate election source.

For Oregon Country, `scripts/oregon-seam.mjs` aligns twelve sections of the
northern fill to the adjacent southern arcs during US tile preparation.
The two faces retain their dated owners. The western modern survey strokes
are hidden through 1845, and the shared boundary appears in 1846. Shared
arcs control adjacent ownership cells' simplification, preventing internal water
slivers. Neutral coast points inherit shared importance where available; water
corrections simplify normally. Quantized rings with no drawable area are omitted
from that tile, while original geometry still forces descendant refinement.
The Atlantic compiler closes rings after simplification so the vector tile encoder
keeps the last distinct corner. It checks the remaining strokes against land
at the same zoom. An island that collapses to a line keeps its full source
for child tiles without leaving a selection stroke on open water.

The main page loads `scene.bin` for chronology metadata. Native workers load the
smaller `manifest.bin`, the compressed tile directory and only visible chunks.
They do not load unit records, configurations, authoring geometry or coast
packages. The existing bounded chunk cache, cancellation, content hashes and
native parent-tile fallback apply to all four countries. No runtime historical
GeoJSON index, viewport mosaic, coast switching job or private tile-cache patch
is used by these snapshots. Other countries and elections retain their paths.

The delivery format and zoom/precision contract are described in
`russia-historical-renderer.md`. The generated Canadian, US and UK archives
package retained geometry. A session downloads only the chunks it needs.

## Local verification

`npm run build:historical-tiles` rebuilds all three delivery archives from retained
inputs. Build one with `node --max-old-space-size=14000
scripts/build-atlantic-history-tiles.mjs canada` (or `united-states` or `united-kingdom`).
Changing retained coast/history inputs requires rebuilding their tiles.

`npm run test:historical-tiles` checks every source and archive hash, every tile
offset, every year's ownership and unit records, canonical land/water at several
zooms, and bounded cache reuse. Its browser scenarios render all 161 Canadian, 218 US and 319 UK
years, province and historical selections, independence transitions, overseas
search, modern restoration, US elections, coast pixels, zoom reversals, rotation,
phone layout and country changes. Russia's existing timeline, coastline, seam
and selection scenarios remain applicable to the shared renderer.

Dense geographic regressions remain in `uk-history-coast`, `uk-history-florida`,
`uk-history-north-america`, `uk-history-overview-borders`,
`historical-region-seams` and `historical-coast-water`. Their readiness and border
queries use the native source; paint-hidden edges are excluded when checking
visible strokes. These checks use headless Chrome and do not establish frame
rates on a physical phone.

## UK 1889 interaction cost

The retained chronology has 25,862 ownership slots, but its prepared physical
partition uses only 1,104 face IDs. Dissolved source cells remain in the authoring
tables for provenance; they must not inflate runtime paint or hover state.
Generated scene metadata lists geometry-backed IDs in `renderFaces`, including
all edge-adjacent cells. The renderer caches unit ownership for at most four date
configurations and returns the same compact hover membership for a date/unit.
Older scenes without this optional field retain their previous edge-based paint
rules, with cached hover membership.

In geometry-backed scenes, edges already carry their left and right face IDs.
Administrative lines compare
the owners of those faces, retaining the physical-coast and selection-only
exclusions. Selected outlines compare whether exactly one adjacent face belongs
to the selection. The optimized selected outline does not enumerate every coastline segment in a
paint expression. Repeated selection updates for the same date and unit do no
work. Geometry, source IDs, layer IDs, coast precision and tile caches are unchanged.

The UK 1889 performance scenario exercises actual drag/wheel input, compact
Canada hover membership and selected outline size. It complements the geographic
pixel, shared-border, selection, date and modern-restoration regressions; waiting
for tiles to finish alone does not establish smooth camera interaction.
