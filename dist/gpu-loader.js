function loadError(error){
  console.error(error);
  document.getElementById('map-loading').hidden=true;
  document.getElementById('status').textContent='Map could not load';
  document.getElementById('load-error').hidden=false;
  document.getElementById('retry').onclick=()=>location.reload();
}
try{
  const modules={AtlasRussia:'russia.mjs',AtlasSoutheastAsia:'southeast-asia.mjs',AtlasArchipelago:'archipelago.mjs',AtlasSearchRanking:'search-ranking.mjs',AtlasJapan:'japan.mjs',AtlasStatistics:'statistics.mjs',AtlasQuiz:'quiz-engine.mjs',AtlasPlaceTools:'place-tools.mjs',AtlasKorea:'korea-portal.mjs',AtlasMongolia:'mongolia.mjs',AtlasTheme:'atlas-theme.mjs',AtlasLines:'adaptive-lines.mjs',AtlasMotion:'motion.mjs',AtlasCapitals:'capitals.mjs',AtlasWater:'water.mjs',AtlasSatellite:'satellite.mjs',AtlasExplore:'explore.mjs',AtlasLabels:'labels.mjs',AtlasView:'view-state.mjs'};
  modules.AtlasComfortModule='atlas-comfort.mjs';
  modules.AtlasTypography='inline-typography.mjs';
  modules.AtlasSettings='settings.mjs';
  modules.AtlasPerformance='map-performance.mjs';
  modules.AtlasCountryRenderPipeline='country-render-pipeline.mjs';
  modules.AtlasGlobeRenderer='globe-renderer.mjs';
  modules.AtlasGlobeNavigation='globe-navigation.mjs';
  modules.AtlasInput='map-interaction.mjs';
  modules.AtlasPlaceSearch='place-search.mjs';
  modules.AtlasInteractionPolicy='interaction-policy.mjs';
  modules.AtlasFirstLevelQuiz='first-level-quiz.mjs';
  modules.AtlasMapQuiz='map-quiz.mjs';modules.AtlasUsCountyQuiz='us-county-quiz.mjs';modules.AtlasCityQuiz='city-quiz.mjs';modules.AtlasChinaMiscQuiz='china-misc-quiz.mjs';
  modules.AtlasQuizRecords='quiz-records.mjs';
  modules.AtlasQuizRecordsCore='quiz-records-core.mjs';
  modules.AtlasQuizModes='quiz-modes.mjs';
  modules.AtlasZoomLock='zoom-lock.mjs';
  modules.AtlasMapSources='map-sources.mjs';
  modules.AtlasChinaPage='china-page.mjs';
  modules.AtlasCountryPage='country-page.mjs';
  modules.AtlasFeedback='feedback.mjs';
  modules.AtlasFlagViewer='flag-viewer.mjs';
  modules.AtlasRegionColors='region-colors.mjs';
  modules.AtlasSouthernAfrica='southern-africa.mjs';
  modules.AtlasEurope='europe.mjs';
  modules.AtlasChinaLevels='china-levels.mjs';
  modules.AtlasSheet='mobile-sheet.mjs';
  modules.AtlasCountryLoader='country-loader.mjs';
  modules.AtlasCameraFit='camera-fit.mjs';
  modules.AtlasMapScene='map-scene.mjs';
  modules.AtlasPointer='pointer-performance.mjs';
  modules.AtlasGeoPack='geo-pack.mjs';
  modules.AtlasChinaSources='china-sources.mjs';
  modules.AtlasChinaMobile='china-mobile.mjs';
  // Overlap the module graph and renderer startup. Never wait for the
  // country adapters to start fetching the first map.
  const sceneReady=import('./map-scene.mjs'),landReady=import('./world-land.mjs');
  const [renderer,performanceSettings,settings]=await Promise.all([
    import('./vendor/maplibre-gl.mjs'),import('./map-performance.mjs'),import('./settings.mjs')
  ]);
  window.maplibregl=renderer;
  const {initial,lowMemory}=window.AtlasEntry;
  let country=window.AtlasCountries.countries[initial];
  const start=country?null:await import('./start.mjs');
  const projection=()=>!country||country.polar?'globe':settings.getSettings().projection;
  // Keep a daylight base for the scene to restore when the device theme changes.
  const background=start?'#e7edf0':country.background||'#f4f0e7';
  renderer.setWorkerCount(lowMemory?1:2);
  const map=new renderer.Map({
    container:'map',maxTileCacheSize:lowMemory?12:48,maxTileCacheZoomLevels:2,
    ...(lowMemory?{pixelRatio:Math.min(devicePixelRatio||1,2)}:{}),
    style:{
      version:8,projection:{type:projection()},
      sources:{},layers:[{id:'background',type:'background',paint:{'background-color':background}}],transition:{duration:0,delay:0}
    },
    ...(start?start.worldCamera(document.getElementById('map')):countryCamera(country)),
    minZoom:.5,maxZoom:start?6:16,renderWorldCopies:!!country?.worldCopies,
    dragRotate:false,pitchWithRotate:false,touchPitch:false,maxPitch:0,attributionControl:false,
    canvasContextAttributes:performanceSettings.contextOptions(),fadeDuration:0
  });
  function countryCamera(info){
    if(!info.map?.center&&info.home.bounds)return {bounds:info.home.bounds,fitBoundsOptions:{padding:30}};
    return {center:info.map?.center||[105,36],zoom:info.map?.zoom??3};
  }
  window.AtlasEntry.map=map;
  const rememberCamera=event=>{
    if(event.originalEvent)window.AtlasEntry.previewCamera={center:map.getCenter(),zoom:map.getZoom()};
  };
  if(!start)map.on('move',rememberCamera);
  window.AtlasEntry.finishPreview=()=>{
    map.off('move',rememberCamera);
  };
  const firstFrame=async()=>{
    const [,scene,land]=await Promise.all([new Promise(resolve=>map.once('load',resolve)),sceneReady,landReady]);
    scene.createMapScene(map);
    await renderer.importScriptInWorkers(new URL('maplibre-worker-protocols.mjs',location.href).href);
    if(start){
      const overview=await land.addOverview(map);
      if(overview&&!window.AtlasEntry.current)await start.chooseOnMap(map);
      country=window.AtlasCountries.countries[await window.AtlasEntry.firstCountry];
      map.stop().resize().setMaxZoom(16).setRenderWorldCopies(!!country.worldCopies);
      if(map.getProjection().type!==projection())map.setProjection({type:projection()});
      map.setPaintProperty('background','background-color',country.background||'#f4f0e7');
      overview?.setCountry(country.id);
      const camera=countryCamera(country);
      if(camera.bounds)map.fitBounds(camera.bounds,{...camera.fitBoundsOptions,animate:false});
      else map.jumpTo(camera);
      map.on('move',rememberCamera);
    }
    // The same per-map promise is reused by app.js.
    land.addOverview(map).then(overview=>{
      if(!overview||map.getZoom()>=7||country.polar)return;
      function reveal(){
        if(!map.isSourceLoaded('globe-overview-land')||!map.isSourceLoaded('globe-overview-borders'))return;
        map.off('render',reveal);
        document.getElementById('map-loading').hidden=true;
      }
      map.on('render',reveal);map.triggerRepaint();
    });
  };
  await Promise.all([firstFrame(),...Object.entries(modules).map(async([name,file])=>{window[name]=await import('./'+file);})]);
  window.AtlasChinaPage.mountChinaPage();
  window.AtlasFlagViewer.createFlagViewer();
  const script=document.createElement('script');
  script.src='app.js';script.onerror=loadError;
  document.head.append(script);
}catch(error){loadError(error);}
