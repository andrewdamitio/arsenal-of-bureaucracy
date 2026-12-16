// Builds the Map tab's US outline and state borders from the Census Bureau's cartographic boundary file.
// 1. Download https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_state_20m.zip and unzip it.
// 2. npm install shapefile d3-geo topojson-server topojson-simplify topojson-client
// 3. node tools/usmap.mjs path/to/cb_2023_us_state_20m.shp 0.3   (the second number is how much detail to keep)
// It writes usmap.json; its outer and inner paths go into USMAP in index.html. Puerto Rico is left out (Albers USA has no inset for it).
import shapefile from 'shapefile';import {geoAlbersUsa,geoPath} from 'd3-geo';import {topology} from 'topojson-server';import {presimplify,simplify,quantile} from 'topojson-simplify';import {feature,mesh,merge} from 'topojson-client';import fs from 'fs';
const [shp,q]=process.argv.slice(2);
const gj=await shapefile.read(shp,shp.replace(/\.shp$/,'.dbf'));
gj.features=gj.features.filter(f=>f.properties.STUSPS!=='PR');
let t=presimplify(topology({states:gj},1e5));t=simplify(t,quantile(t,+q||.3));
const proj=geoAlbersUsa().scale(1300).translate([487.5,305]),P=geoPath(proj).digits(1);
const st=feature(t,t.objects.states).features.map(f=>({id:f.properties.STUSPS,n:f.properties.NAME,d:P(f)}));
const inner=P(mesh(t,t.objects.states,(a,b)=>a!==b)),outer=P(merge(t,t.objects.states.geometries));
const out={src:'US Census Bureau, 2023 Cartographic Boundary File, States, 1:20,000,000 (cb_2023_us_state_20m)',proj:'Albers USA, scale 1300, translate [487.5,305], 975×610',states:st,inner,outer};
fs.writeFileSync('usmap.json',JSON.stringify(out));
console.log(st.length,'states', (JSON.stringify(out).length/1024).toFixed(0)+'KB', 'outer',(outer.length/1024).toFixed(0)+'KB');
// self-check: some known points
for(const [n,lon,lat] of [['Washington DC',-77.0369,38.9072],['Anchorage',-149.9003,61.2181],['Honolulu',-157.8583,21.3069],['Seattle',-122.3321,47.6062],['Miami',-80.1918,25.7617]])console.log(n,proj([lon,lat]).map(v=>v.toFixed(1)).join(','));
