// Country differences belong in data declarations, not in the renderer or UI.
import './countries.js';
const {ids,countries}=globalThis.AtlasCountries;
// Only the loaded boundary chunk needs a paint lookup. Keep its identifiers
// out of the serialized map style and release them with the GeoJSON source.
export const sourceRegionIds=new WeakMap();
export const shadePalette=['#e3eee9','#c7e2d8','#a5d2c8','#7bb9b1','#529ca4','#367b8d','#285675'];
export const missingColor='#d6d5cf';
// Keep literal colors in the style so the scene can apply dark mode and hover.
// Zero (or absent state) draws the normal or selected fill.
export const metricPalette=[...shadePalette,missingColor];
export function metricFill(base){
 return ['match',['number',['feature-state','metricShade'],0],...metricPalette.flatMap((color,i)=>[i+1,color]),base];
}
// Statistics paths, colour levels and level names are declared per country in countries.js.
export const countryColorData=Object.fromEntries(ids.map(id=>[id,{statistics:countries[id].statistics,...countries[id].colors}]));
export const colorMetrics = ['population','populationDensity','gdp','gdpPerCapita'];
export const colorLabels = {none:'None',population:'Population',populationDensity:'Population density',gdp:'GDP',gdpPerCapita:'GDP per capita'};
export const subdivisionColorLabels=Object.fromEntries(ids.filter(id=>countries[id].levelNames).map(id=>[id,countries[id].levelNames]));
export function colorLayerProfile(layer,country){
 const c=countryColorData[country];if(!c||layer.type!=='fill'||layer.metadata?.atlas?.thematic)return null;
 const id=layer.id.replace(/-motion$/,'').replace(/-selection-fill$/,'-fill');
 const layers=c.layers||new RegExp('^'+country+'-(?!portal|international).*-fill$');
 if(!layers.test(id)||/(?:city|settlement)-(?:hit|fill)$/.test(id))return null;
 const primary=(c.primary||new RegExp('^'+country+'-(?:.*-)?first(?:-coastal)?-fill$')).test(id);
 const level=primary?1:/city-district|third|wards/.test(id)?3:2;
 return {...(c.geography||{id:'id',parent:'parent'}),...(id.startsWith('city-district')?{parent:'parentCity'}:{}),primary,level,...(country==='united-states'&&layer.metadata?.atlas?.statisticsParent?{scope:layer.metadata.atlas.statisticsParent}:{}),inheritOpacity:country==='china'||id==='japan-local-wards-fill'};
}
