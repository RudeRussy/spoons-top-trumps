const puppeteer = require('puppeteer');
(async () => {
  const b = await puppeteer.launch({headless:true, executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args:['--no-sandbox','--disable-gpu']});
  const results = {};
  for (const vp of [{w:390,h:844,name:'390x844'},{w:320,h:568,name:'320x568'}]) {
    const res = {};
    const errors = [];
    // ---- PAGE A: haptics + fire test on a CLEAN page (stacked dispatch loops starve rAF) ----
    {
      const p = await b.newPage();
      await p.setViewport({width:vp.w,height:vp.h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
      p.on('pageerror', e => errors.push('A:'+e.message));
      await p.goto('http://localhost:8002/', {waitUntil:'networkidle2'});
      await new Promise(r=>setTimeout(r,1000));
      await p.evaluate(() => { navigator.vibrate = q => { (window.__vibes=window.__vibes||[]).push(q); return true; }; try { startGame('arcade'); } catch(e){} });
      await new Promise(r=>setTimeout(r,400));
      await p.evaluate(() => { try { fiMidGameStart(); } catch(e){} });
      await new Promise(r=>setTimeout(r,900));
      res.fiOn = await p.evaluate(() => fi.on);
      const fb = await p.evaluate(() => { const bb=document.getElementById('fiFire'); if(!bb) return null; const r=bb.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
      if (fb) { for (let i=0;i<6;i++){ await p.touchscreen.tap(fb.x, fb.y); await new Promise(r=>setTimeout(r,250)); } }
      await new Promise(r=>setTimeout(r,2500));
      res.fiScore = await p.evaluate(() => { try { return FI.score; } catch(e){ return -1; } });
      res.vibes = await p.evaluate(() => (window.__vibes||[]).length);
      await p.close();
    }
    // ---- PAGE B: chips, hooks, strip, pips, tap path, dispatch ----
    {
      const p = await b.newPage();
      await p.setViewport({width:vp.w,height:vp.h,isMobile:true,hasTouch:true,deviceScaleFactor:2});
      p.on('pageerror', e => errors.push('B:'+e.message));
      await p.goto('http://localhost:8002/', {waitUntil:'networkidle2'});
      await new Promise(r=>setTimeout(r,1200));
      res.stamp = await p.evaluate(() => { const c=document.getElementById('buildChip'); return c ? c.textContent : (typeof BUILD_STAMP!=='undefined'?BUILD_STAMP:'?'); });
      await p.evaluate(() => { try { startGame('arcade'); } catch(e){} });
      await new Promise(r=>setTimeout(r,400));
      res.chips = await p.evaluate(() => {
        const chips = [...document.querySelectorAll('.skill-chip')];
        const bySkill = {};
        chips.forEach(c => { bySkill[c.getAttribute('data-skill')] = c.querySelector('.skill-name').textContent.trim(); });
        return { count: chips.length, bySkill };
      });
      res.hooks = await p.evaluate(() => ['debugFartOff','debugBogRoll','debugFartInvaders','debugWhacka','debugBogWall','debugPintstack','debugCrapMan','debugJukebox'].filter(h => typeof window[h]==='function').length);
      res.strip = await p.evaluate(() => { const s=document.getElementById('bonusStrip'); return s ? {over: s.scrollWidth - s.clientWidth} : null; });
      res.pips = await p.evaluate(() => {
        try {
          game.wave = 3;
          renderBonusScratch();
          const jbP = document.getElementById('jbPips'), psP = document.getElementById('psPips');
          offerBonus('jukebox');
          renderBonusScratch();
          return {
            jbPips: jbP ? jbP.textContent : null,
            psPips: psP ? psP.textContent : null,
            jbArm: !!(document.getElementById('scratchJukebox')||{classList:{contains:()=>false}}).classList.contains('arm'),
            psArm: !!(document.getElementById('scratchPintstack')||{classList:{contains:()=>false}}).classList.contains('arm')
          };
        } catch(e){ return {err:String(e).slice(0,90)}; }
      });
      // real tap path: chip -> sheet -> PLAY -> jukebox screen
      const chipBox = await p.evaluate(() => { const c=document.querySelector('.skill-chip[data-skill="jukebox"]'); if(!c) return null; const r=c.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
      if (chipBox) { await p.touchscreen.tap(chipBox.x, chipBox.y); await new Promise(r=>setTimeout(r,350)); }
      res.sheetAfterTap = await p.evaluate(() => { const s=document.getElementById('skillSheet'); return s && !s.classList.contains('hidden'); });
      res.sheet = await p.evaluate(() => document.getElementById('skillSheetName').textContent);
      const playBox = await p.evaluate(() => { const bb=document.getElementById('skillSheetPlay'); if(!bb) return null; const r=bb.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; });
      if (playBox) { await p.touchscreen.tap(playBox.x, playBox.y); await new Promise(r=>setTimeout(r,600)); }
      res.jukeboxLaunched = await p.evaluate(() => { const s=document.getElementById('screen-jukebox'); return !!(s && !s.classList.contains('hidden')); });
      res.dispatch = {};
      for (const g of ['fartoff','bogroll','fartinvaders','whacka','bogwall','pintstack','jukebox','crapman']) {
        const r = await p.evaluate((g) => {
          try {
            pendingBonus.queue.length = 0;
            offerBonus(g);
            const took = maybePendingBonus();
            const screenMap = {fartoff:'screen-fartoff',bogroll:'screen-bogroll',fartinvaders:'screen-fartinvaders',whacka:'screen-whacka',bogwall:'screen-bogwall',pintstack:'screen-pintstack',jukebox:'screen-jukebox',crapman:'screen-crapman'};
            const s = document.getElementById(screenMap[g]);
            return {took, visible: !!(s && !s.classList.contains('hidden'))};
          } catch(e){ return {took:false, err:String(e).slice(0,80)}; }
        }, g);
        res.dispatch[g] = r;
        await new Promise(r2=>setTimeout(r2,250));
      }
      res.errors = errors;
      results[vp.name] = res;
      await p.close();
    }
  }
  await b.close();
  console.log(JSON.stringify(results, null, 1));
})();
