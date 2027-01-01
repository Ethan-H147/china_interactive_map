import assert from 'node:assert/strict';
import scenarios from './atlantic-history.test.mjs';
const enter=async p=>{await p.evaluate('document.getElementById("historical-snapshot").click()');await p.waitFor('map.getSource("united-kingdom-first")?.type==="vector"');await p.settle();};
const year=async(p,y)=>{await p.evaluate('document.querySelector('+JSON.stringify('#united-kingdom-history-dock [data-year="'+y+'"]')+').click()');await p.waitFor('currentAtlas().historicalYear==='+y);await p.settle();};
export default [scenarios.find(s=>s.name.startsWith('UK native history')), {
    name:'North American outposts have dated points, independent cards and neutral surroundings',
    options:{width:1350,height:920},
    async run(p,base){
      await p.open(base,'#united-kingdom');
      const view=async(y,center,zoom)=>{
        await p.evaluate('currentAtlas().setHistoryYear('+y+').then(()=>true)');
        await p.evaluate('void map.jumpTo('+JSON.stringify({center,zoom})+')');
        await p.settle();
      };
      const hover=xy=>p.evaluate('currentAtlas().hoverAt(map.project('+JSON.stringify(xy)+'))?.en||null');
      const simpson=[-121.36,61.85],oldCell=[-122.16,62.30];
      await view(1757,[-78.95,40.12],7.5);
      assert.equal(await hover([-78.95,40.12]),null);
      await year(p,1763);
      assert.equal(await hover([-78.95,40.12]),'Thirteen Colonies');
      const straits=[-84.734,45.787];
      await view(1762,straits,7.5);
      assert.equal(await hover(straits),'Fort Michilimackinac');
      assert.equal(await hover([-84.72,45.69]),null);
      await year(p,1763);
      assert.equal(await hover(straits),null);
      await year(p,1764);
      assert.equal(await hover(straits),'Fort Michilimackinac');
      await view(1770,[-83,42.25],7.2);
      assert.equal(await hover([-82.9,42.18]),null);
      assert.equal(await hover([-83.047,42.329]),'Fort Detroit');
      await year(p,1815);
      assert.equal(await hover([-82.9,42.18]),'Upper and Lower Canada');
      await view(1834,simpson,7.3);
      assert.equal(await hover(simpson),'Fort Simpson');
      assert.equal(await hover(oldCell),null);
      const pt=await p.evaluate('(()=>{const r=map.getCanvas().getBoundingClientRect(),q=map.project('+JSON.stringify(simpson)+');return [r.left+q.x,r.top+q.y]})()');
      await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pt[0],y:pt[1]});
      await p.waitFor('map.getFeatureState({source:"united-kingdom-outposts",id:"post-fort-simpson"}).hover');
      await p.tap(pt);
      await p.waitFor('document.getElementById("gb-name").textContent==="Fort Simpson"');
      assert(await p.evaluate('document.getElementById("gb-history-card").textContent.includes("Hudson’s Bay Company")'));
      await year(p,1818);
      assert.equal(await hover(simpson),null);
      assert.equal(await p.evaluate('document.getElementById("gb-dated-unit").value'),'');
      await view(1849,[-123,53],7);
      assert.equal(await hover([-122.9,52.9]),null);
      await year(p,1860);
      assert.equal(await hover([-122.9,52.9]),'British North America');
      await view(1866,oldCell,6);
      assert.equal(await hover(oldCell),'North-Western Territory');
      assert(!await p.evaluate('!!map.getSource("united-kingdom-outposts")'));
      await view(1834,simpson,6);
      await p.evaluate('document.getElementById("gb-search").value="Fort Reliance";document.getElementById("gb-search").dispatchEvent(new Event("input"))');
      await p.tap('#gb-search-results button');
      await p.settle();
      assert.equal(await p.evaluate('document.getElementById("gb-name").textContent'),'Fort Reliance');
      await p.tap('#historical-snapshot');
      await p.waitFor('!map.getSource("united-kingdom-outposts")');
      assert(!await p.evaluate('!!document.querySelector(".post-label")'));
    }
  }, {
    name: 'UK history keeps unrelated world frontiers through the zoom handoff',
    options: {width: 1280, height: 900},
    async run(p, base) {
      await p.send('Page.addScriptToEvaluateOnNewDocument', {source: "localStorage.setItem('boundary-atlas-globe-v1','true');"});
      await p.open(base, '#united-kingdom');
      await p.waitFor('AtlasGlobeOverviewController.snapshot().ready');
      const jump = async (point, zoom) => {
        await p.evaluate('void map.jumpTo({center:'+JSON.stringify(point)+',zoom:'+zoom+'})');
        await p.settle();
      };
      const frontiers = point => p.evaluate('(()=>{const p=map.project('+JSON.stringify(point)+
        ');return map.queryRenderedFeatures([[p.x-6,p.y-6],[p.x+6,p.y+6]]).filter(f=>f.layer.metadata?.atlasInternationalBorder).map(f=>({source:f.source,...f.properties}));})()');
      const rhine = [7.800197,48.581223], mongolia = [113.704781,44.786558];
      const probes = [
        ['France–Germany', rhine, f=>f.overviewOwner==='france', f=>f.previewLayer==='france-international'],
        ['China–Mongolia', mongolia, f=>f.neighbor==='mongolia', f=>f.neighbor==='mongolia'&&f.source==='shared-context-borders']
      ];
      const checkBorders = async stage => {
        for (const [name, point, coarse, precise] of probes) for (const zoom of [3.2,4.5,9]) {
          await jump(point, zoom);
          assert((await frontiers(point)).some(zoom<4?coarse:precise), name+' at zoom '+zoom+' '+stage);
        }
      };
      await checkBorders('in the modern map');
      await enter(p);
      await checkBorders('in the historical map');
      const ireland = [-7.18883,54.337649];
      for (const zoom of [3.2,7]) {
        await jump(ireland, zoom);
        assert(!(await frontiers(ireland)).some(f=>f.overviewOwner==='united-kingdom'||f.previewLayer==='united-kingdom-international'),
          'The modern Irish frontier stays hidden before partition');
      }
      // The modern preview is independent of the dated tile source.
      // Exercise both border providers and verify that only the covered
      // lines are removed, including the western sections of the IBC.
      const checkPair = async (pair, point, zoom, expected) => {
        await jump(point, zoom);
        const drawn = (await frontiers(point)).some(f => (f.pair || f.resolvedFrontier) === pair);
        assert.equal(drawn, expected, pair + ' at zoom ' + zoom);
      };
      const oregon = [-121.661,49.0013];
      await year(p, 1836);
      await checkPair('CAN-USA', oregon, 8, false);
      await checkPair('CAN-USA', [-97.2176,48.9992], 8, true);
      await checkPair('BGD-IND', [88.370056,26.568917], 8, false);
      await year(p, 1846);
      await checkPair('CAN-USA', oregon, 8, true);
      const covered = [
        ['KEN-SSD',[34.456229,4.675911]], ['KEN-TZA',[36.558243,-2.419009]],
        ['ISR-JOR',[35.209851,30.578586]], ['JOR-PSE',[35.560904,31.764675]],
        ['BGD-MMR',[92.643531,21.273302]], ['IND-PAK-KASHMIR',[76.819817,34.939209]],
        ['MOZ-ZMB',[30.417454,-15.623069]], ['ZMB-ZWE',[30.390952,-15.638915]],
        ['EGY-SDN',[36.700572,21.999316]], ['MWI-ZMB',[32.808082,-13.808919]]
      ];
      for (const y of [1924,2025]) {
        await year(p,y);
        for (const [pair,point] of covered) await checkPair(pair, point, 8, y === 2025);
        await checkPair('KEN-TZA', covered[1][1], 3.3, y === 2025);
      }
      const punjab = [74.580869,31.594254];
      await year(p, 1946);
      await jump(punjab, 7);
      assert(!(await frontiers(punjab)).some(f=>f.resolvedFrontier==='IND-PAK'), 'British India omits the modern Pakistan frontier');
      await year(p, 1947);
      assert((await frontiers(punjab)).some(f=>f.resolvedFrontier==='IND-PAK'), 'The Pakistan frontier returns after partition');
      await p.evaluate('void document.querySelector("#historical-snapshot").click()');
      await p.waitFor('map.getSource("united-kingdom-first")?.type==="geojson"');
      await jump(ireland, 7);
      assert((await frontiers(ireland)).some(f=>f.previewLayer==='united-kingdom-international'), 'Leaving history restores the original UK frontier');
    }
  }];
