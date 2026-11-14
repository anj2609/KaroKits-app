import { readFileSync, readdirSync } from 'node:fs';
for (const f of readdirSync('.').filter(f => f.startsWith('result-'))) {
  const r = JSON.parse(readFileSync(f, 'utf8'));
  const s = x => x ? `n=${x.n} p50=${x.p50.toFixed(1)} p95=${x.p95.toFixed(1)} p99=${x.p99.toFixed(1)} max=${x.max.toFixed(1)} >33=${x.over33} drawsP50/P95/max=${x.drawsP50}/${x.drawsP95}/${x.drawsMax}` : 'n/a';
  console.log(`\n== ${r.tag} | ${r.info.renderer.slice(0,60)} | title=${r.info.titleMs.toFixed(0)}ms load=${r.info.loadEvent.toFixed(0)} | lastT=${r.lastT.toFixed(1)} ended=${JSON.stringify(r.endedAt)} strokes=${r.strokes} cuts=${r.cuts} aborts=${r.aborts} errors=${r.errors.length}`);
  console.log(' early(2-30):', s(r.early)); console.log(' mid(30-70):', s(r.mid)); console.log(' peak(70+):', s(r.peak));
  console.log(' jsWork early', JSON.stringify(r.jsWorkEarly), 'peak', JSON.stringify(r.jsWorkPeak));
  console.log(` heap title=${r.heapTitleMB.toFixed(1)} end=${r.heapEndMB.toFixed(1)} peakSampled=${r.heapPeakSampledMB.toFixed(1)} alloc=${r.heapAllocMBperSecAfterEarly.toFixed(2)}MB/s gc=${r.gcEvents} tex=${r.texN}/${r.texMB.toFixed(1)}MB biggest=${r.biggestTex}`);
  console.log(' sampEarly', JSON.stringify(r.sampEarly)); console.log(' sampPeak', JSON.stringify(r.sampPeak));
}
