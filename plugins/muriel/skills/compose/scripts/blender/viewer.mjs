// SPDX-License-Identifier: MIT
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = id => document.getElementById(id);
const { report, models, frames, image, shots } = JSON.parse($('payload').textContent);
const { title, views, studio, flight, revisions, map, alignment } = report;
const stage = $('stage'), canvas = $('orbit');
const camera = new T.PerspectiveCamera(45, 1, studio.near ?? .05, studio.far ?? 5000);
let mode = 'model', revision = 'both', renderer, controls, scenes;
let running = false, animation;
document.title = $('title').textContent = title;
$('capture').hidden = !shots;
$('aerial').hidden = !image;
function warn(message) {
  $('problem').hidden = false;
  $('problem').textContent = message;
}

function table(id, rows) {
  const table = $(id);
  rows.forEach((cells, i) => {
    const row = table.insertRow();
    cells.forEach((text, j) => {
      const cell = document.createElement(i && j ? 'td' : 'th');
      cell.textContent = text;
      row.append(cell);
    });
  });
}

const number = n => n.toLocaleString('en-US');
const labels = alignment ? revisions.map(r => r.label) : ['Before', 'After'];
table('totals', [['Cost', ...labels, 'Change'],
  ...Object.entries({ triangles: 'Triangles', draws: 'Draws per pass', rawBytes: 'Source bytes',
    gzipBytes: 'Gzip bytes' }).map(([key, text]) => {
    const delta = report.delta[key];
    return [text, ...revisions.map(r => number(r[key])), (delta > 0 ? '+' : '') + number(delta)];
  })]);
$('scope').textContent = report.scope;
for (const r of revisions) {
  const label = document.createElement('h3');
  label.textContent = r.label;
  $('files').append(label);
  for (const f of r.files) {
    const p = document.createElement('p');
    p.textContent = `${f.name} · ${number(f.rawBytes)} bytes · ${number(f.gzipBytes)} gzip bytes`;
    $('files').append(p);
  }
}

if (alignment) {
  const { unit, tolerance, checks } = alignment;
  const failed = checks.filter(c => !c.pass).length;
  $('checks').hidden = false;
  $('left').textContent = $('before').textContent = revisions[0].label;
  $('right').textContent = $('after').textContent = revisions[1].label;
  if (failed) $('checks').textContent = `Alignment · ${failed} failed`;
  $('summary').textContent = `${checks.length - failed} of ${checks.length} alignment checks passed`;
  const mm = unit === 'm' && tolerance < .01;
  const display = n => mm ? n * 1000 : n;
  const symbol = mm ? 'mm' : unit;
  $('limit').textContent = `Allowed gap up to ${display(tolerance)} ${symbol} between ${revisions[0].label} and ${revisions[1].label}.`;
  function showGap({ gap, pass }) {
    const value = display(gap);
    const rounded = Number(value.toPrecision(4));
    // Don't round a failure down to the allowed limit.
    return (rounded <= display(tolerance)) === pass ? rounded : value;
  }
  const sorted = [...checks].sort((a,b) => a.pass - b.pass || a.kind.localeCompare(b.kind) || b.gap - a.gap);
  table('gaps', [['Part', 'Check', 'Gap (' + symbol + ')', 'Result'],
    ...sorted.map(c => [c.name, c.kind, showGap(c), c.pass ? 'Pass' : 'Fail'])]);
  sorted.forEach((c,i) => {
    if (!c.pass) $('gaps').rows[i+1].classList.add('failed');
  });
}

if (image) {
  const plan = $('plan'), ctx = plan.getContext('2d'), img = new Image();
  [plan.width, plan.height] = map.size;
  let overlay = true;
  function drawMap() {
    ctx.drawImage(img, 0, 0);
    if (!overlay) return;
    const unit = Math.max(plan.width, plan.height) / 900;
    function stroke(rgb) {
      for (const [width, color] of [[5, '#101719'], [2.5, rgb]]) {
        ctx.lineWidth = unit * width;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    for (const [x,y] of map.outline) ctx.lineTo(x,y);
    ctx.closePath();
    stroke('#81ebe4');
    for (const { projected: [x,y], observed: [a,b] } of map.checks) {
      ctx.beginPath();
      ctx.arc(x,y,10*unit,0,2*Math.PI);
      stroke('#81ebe4');
      ctx.beginPath();
      ctx.moveTo(a-6*unit,b); ctx.lineTo(a+6*unit,b);
      ctx.moveTo(a,b-6*unit); ctx.lineTo(a,b+6*unit);
      stroke('#fff7e6');
    }
  }
  img.onload = () => {
    if (img.naturalWidth !== plan.width || img.naturalHeight !== plan.height) {
      warn('The image dimensions differ from the calibrated extent.');
      $('aerial').hidden = true;
    } else drawMap();
  };
  img.onerror = () => warn('Could not open the aerial.');
  img.src = image;
  $('toggle').onclick = () => {
    overlay = !overlay;
    $('toggle').setAttribute('aria-pressed', overlay);
    drawMap();
  };
  $('credit').textContent = map.credit;
  table('errors', [['Point', 'Δx px', 'Δy px', 'Gap px'],
    ...map.checks.map(p => [p.name, p.dx.toFixed(1), p.dy.toFixed(1), p.errorPx.toFixed(1)])]);
  $('rms').textContent = `Root mean square gap ${map.rmsPx.toFixed(2)} px. Positive offsets run right and down in image pixels.`;
}

function scene(model) {
  const s = new T.Scene();
  const sun = new T.DirectionalLight(0xfff3db, 2.15);
  sun.position.set(...(studio.sun ?? [.38,.62,-.82]));
  const subject = new T.ObjectLoader().parse(model);
  subject.traverse(o => {
    if (o.isMesh) o.geometry.setDrawRange(...o.geometry.userData.range);
  });
  s.add(subject, sun, new T.HemisphereLight(0xdcecf7, 0x817569, 1.65));
  if (studio.floor) {
    const { y, color, size } = studio.floor;
    const plane = new T.Mesh(new T.PlaneGeometry(size,size), new T.MeshStandardMaterial({ color }));
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = y;
    s.add(plane);
  }
  s.background = new T.Color(studio.sky ?? 0xcbdfe7);
  if (studio.fog) s.fog = new T.FogExp2(s.background, studio.fog);
  return s;
}

// Check the serialized meshes against the structural counts once, on demand.
// Keep studio lights, hide the floor and submit every mesh to a 1 px scissor.
function audit() {
  if (!renderer || $('audit').textContent) return;
  renderer.setScissorTest(true);
  renderer.setScissor(0, 0, 1, 1);
  const results = scenes.map((s, i) => {
    const [subject, , , floor] = s.children;
    const culled = [];
    subject.traverse(o => {
      if (o.isMesh && o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
    });
    if (floor) floor.visible = false;
    try {
      renderer.render(s, camera);
      const { calls, triangles } = renderer.info.render;
      const match = calls === revisions[i].draws && triangles === revisions[i].triangles;
      return { calls, triangles, match };
    } finally {
      if (floor) floor.visible = true;
      culled.forEach(o => { o.frustumCulled = true; });
    }
  });
  $('audit').textContent = results.every(r => r.match)
    ? 'WebGL confirmed both triangle and draw counts with culling disabled.'
    : 'WebGL counts differ. Check the serialized meshes. ' + results.map(r =>
      number(r.triangles) + ' triangles in ' + r.calls + ' draws').join(' → ');
}

function draw() {
  if (!renderer || mode !== 'model') return;
  const pair = revision === 'both', stack = stage.classList.contains('stack');
  const w = Math.floor(stage.clientWidth / (pair && !stack ? 2 : 1));
  const h = Math.floor(stage.clientHeight / (pair && stack ? 2 : 1));
  if (w < 1 || h < 1) return;
  camera.aspect = w/h;
  // Allow room for the subject when a wide view shares a narrow pane.
  camera.zoom = Math.min(1, camera.aspect / 1.50);
  camera.updateProjectionMatrix();
  renderer.setScissorTest(true);
  scenes.forEach((s,i) => {
    if (!pair && revision !== (i ? 'after' : 'before')) return;
    const x = pair && !stack ? i*w : 0, y = pair && stack ? (1-i)*h : 0;
    renderer.setViewport(x,y,w,h);
    renderer.setScissor(x,y,w,h);
    renderer.render(s,camera);
  });
}

function aim({ eye, target, fov }) {
  camera.position.set(...eye);
  camera.fov = fov;
  controls.target.set(...target);
  controls.update();
  draw();
}
function pause() {
  running = false;
  cancelAnimationFrame(animation);
  $('play').textContent = 'Play flyby';
}
function seek(i) {
  $('frame').value = i;
  $('time').textContent = (i/flight.fps).toFixed(1) + ' s';
  aim(frames[i]);
}
function resetView() {
  pause();
  $('frame').value = 0;
  $('time').textContent = flight.seconds + ' s';
  if (renderer) aim(views[$('view').selectedIndex]);
}
function resize() {
  if (mode !== 'model' && mode !== 'capture') return;
  stage.classList.toggle('stack', stage.clientWidth / stage.clientHeight < 1.52);
  renderer?.setSize(stage.clientWidth, stage.clientHeight, false);
  draw();
}
function refresh() {
  if (mode === 'metrics') audit();
  const pair = revision === 'both';
  for (const id of ['model','capture','checks','metrics','aerial','before','both','after'])
    $(id).setAttribute('aria-pressed', id === mode || id === revision);
  $('alignment').hidden = mode !== 'checks';
  $('cost').hidden = mode !== 'metrics';
  $('map').hidden = mode !== 'aerial';
  stage.hidden = $('tools').hidden = $('status').hidden = ['checks','metrics','aerial'].includes(mode);
  $('playback').hidden = $('move').hidden = canvas.hidden = mode !== 'model';
  $('shots').hidden = mode !== 'capture';
  $('left').hidden = revision === 'after';
  $('right').hidden = revision === 'before';
  stage.classList.toggle('pair', pair);
  if (mode === 'capture') {
    [...$('shots').children].forEach((img,i) => {
      img.src = shots[$('view').selectedIndex][i];
      img.hidden = !pair && revision !== (i ? 'after' : 'before');
    });
  }
  $('caption').textContent = mode === 'capture' ? 'Project captures' : 'Studio lighting · Shared camera';
  resize();
}

views.forEach(v => $('view').add(new Option(v.name, v.id)));
$('view').onchange = () => { resetView(); refresh(); };
$('reset').onclick = resetView;
for (const id of ['model','capture','checks','metrics','aerial']) {
  $(id).onclick = () => { pause(); mode = id; refresh(); };
}
for (const id of ['before','both','after']) {
  $(id).onclick = () => { revision = id; refresh(); };
}
$('frame').max = frames.length-1;
$('frame').oninput = e => { pause(); seek(Number(e.target.value)); };
$('play').onclick = () => {
  if (running) return pause();
  running = true;
  $('play').textContent = 'Pause';
  const start = Number($('frame').value);
  const offset = start === frames.length-1 ? 0 : start;
  const t0 = performance.now();
  function tick(t) {
    const i = Math.min(frames.length-1, offset + Math.floor((t-t0)*flight.fps/1000));
    seek(i);
    if (i === frames.length-1) pause();
    else animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
};
function zoom(factor) {
  pause();
  camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
  controls.update();
}
$('closer').onclick = () => zoom(.8);
$('farther').onclick = () => zoom(1.25);
canvas.onkeydown = e => {
  if (!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key)) return;
  e.preventDefault(); pause();
  const d = camera.position.clone().sub(controls.target);
  const s = new T.Spherical().setFromVector3(d);
  s.theta += e.key === 'ArrowRight' ? .10 : e.key === 'ArrowLeft' ? -.10 : 0;
  s.phi += e.key === 'ArrowDown' ? .10 : e.key === 'ArrowUp' ? -.10 : 0;
  s.phi = T.MathUtils.clamp(s.phi, .01, Math.PI-.01);
  camera.position.copy(controls.target).add(d.setFromSpherical(s));
  controls.update();
};
addEventListener('keydown', e => { if (e.key === 'Escape') pause(); });
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
try {
  renderer = new T.WebGLRenderer({canvas, antialias: true});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = studio.exposure ?? 1.1;
  scenes = models.map(scene);
  controls = new OrbitControls(camera, canvas);
  controls.addEventListener('start', pause);
  controls.addEventListener('change', draw);
  resetView(); refresh();
  // Exports use the exact recipe size at DPR 1 without UI or a dividing seam.
  window.renderFrame = ({eye,target,fov}) => {
    renderer.setScissorTest(false);
    renderer.setSize(flight.width,flight.height,false);
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.zoom = 1;
    camera.aspect = flight.width/flight.height;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    renderer.render(scenes[1],camera);
    return canvas.toDataURL('image/png');
  };
} catch (e) {
  renderer = null;
  $('model').hidden = true;
  warn('3D preview unavailable. ' + e.message);
  mode = shots ? 'capture' : 'metrics';
  refresh();
}
