import { readFileSync, writeFileSync } from 'node:fs';

// The pinned snk renderer uses a 16px grid and 100ms per route step.
function smooth(svg) {
  const duration = Number(svg.match(/animation:none linear (\d+)ms/)[1]);
  const head = svg.split('@keyframes s0{')[1].split('.s.s0{')[0];
  const points = [...head.matchAll(/([\d.,%]+)\{transform:translate\((-?\d+)px,(-?\d+)px\)/g)]
    .flatMap(([, times, x, y]) => times.split(',').map(t => ({
      step: Math.round(parseFloat(t) * duration / 10000), x: +x, y: +y
    }))).sort((a, b) => a.step - b.step);
  const end = points.pop();
  const first = points[0];
  if (first.step !== 0 || end.x !== first.x || end.y !== first.y ||
      end.step !== duration / 100 - 1) throw Error('Unexpected snake loop');

  // Round each corner with a quadratic curve, staying within the original cell.
  // Sample only near turns. CSS interpolates the long straight runs directly.
  const frames = [];
  const n = points.length;
  const stepMs = 125;
  for (let i = 0; i < n; i++) {
    const p = points[i], prev = points[(i+n-1)%n], next = points[(i+1)%n];
    const before = p.step - prev.step + (i === 0 ? end.step : 0);
    const after = next.step - p.step + (i === n-1 ? end.step : 0);
    if (before <= 0 || after <= 0) throw Error('Unexpected keyframe timing');
    for (let j = 0; j <= 4; j++) {
      const t = j / 4;
      const coord = k => +(p[k] + 0.4 * ((1-t)**2 * (prev[k]-p[k])/before +
                                            t**2 * (next[k]-p[k])/after)).toFixed(2);
      const step = (p.step + 0.8*t - 0.4 + end.step) % end.step;
      frames.push({ percent: +(100*step/end.step).toFixed(4), x: coord('x'), y: coord('y') });
    }
  }
  frames.sort((a,b) => a.percent-b.percent);
  if (frames[0].percent !== 0) throw Error('Missing initial frame');
  frames.push({...frames[0], percent: 100});
  const route = frames.map(f => f.percent+'%{transform:translate('+f.x+'px,'+f.y+'px)}').join('');
  const body = [...svg.matchAll(/<rect class="s s(\d+)"/g)];
  if (!body.length || !svg.includes('@keyframes s0{')) throw Error('Missing snake');
  const cycle = end.step * stepMs;
  const segments = body.map(([,i]) => '.s.s'+i+'{animation-delay:'+(i*stepMs-cycle)+'ms}').join('');
  const style = '.s{fill:var(--cs);animation:route '+cycle+'ms linear infinite}' +
    '@keyframes route{'+route+'}' + segments;
  return svg.replace(/\.s\{shape-rendering:[^}]+\}@keyframes s0\{[\s\S]*?<\/style>/, style+'</style>')
    .replaceAll(duration+'ms',cycle+'ms');
}

for (const file of process.argv.slice(2)) {
  const svg = smooth(readFileSync(file,'utf8'));
  if (!svg.includes('@keyframes route{') || svg.includes('@keyframes s0{')) throw Error('Unexpected SVG structure');
  writeFileSync(file,svg);
}
