// App-local, not attached to a character or included in scene/action files.
// The active camera still travels with a scene and frames PNG exports as usual.
const STORAGE = 'poseme.camera.v1';
const MAX_VIEWS = 8;
const locks = new WeakMap();

function validView(v) {
  const point = a => Array.isArray(a) && a.length === 3 &&
    a.every(n => Number.isFinite(n) && Math.abs(n) < 1e6);
  const d = v?.dimensions;
  return Number.isInteger(v?.slot) && v.slot >= 1 && v.slot <= MAX_VIEWS &&
    point(v.position) && point(v.target) &&
    Math.hypot(...v.position.map((n,i) => n - v.target[i])) > 0.0001 &&
    [v.fov, v.aspect, v.near, v.far, d?.height, d?.width, d?.depth]
      .every(n => Number.isFinite(n) && n >= 0 && n < 1e7) &&
    v.fov >= 15 && v.fov <= 100 && v.aspect > 0.001 && v.aspect < 1000 &&
    v.near > 0 && v.near < v.far && d.height > 0.001 && d.width > 0.001;
}

function readViews(raw) {
  let items;
  try { items = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(items)) return [];
  const unique = new Map();
  for (const v of items) if (validView(v)) unique.set(v.slot, v);
  return [...unique.values()].sort((a,b) => a.slot - b.slot);
}

export function cameraBookmarkRows({camera, orbit, row, btn, toast, requestRender, safeGet,
    safeSet, fitDistance, getDimensions, setDimensions, refresh}) {
  const views = readViews(safeGet(STORAGE));
  const locked = locks.has(orbit);

  function toggleLock() {
    // TransformControls owns orbit.enabled while a joint is dragged.
    // Only block navigation gestures, never explicit presets, Fit or scene loading.
    if (locked) {
      Object.assign(orbit, locks.get(orbit));
      locks.delete(orbit);
    } else {
      const {enablePan, enableRotate, enableZoom} = orbit;
      locks.set(orbit, {enablePan, enableRotate, enableZoom});
      orbit.enablePan = orbit.enableRotate = orbit.enableZoom = false;
    }
    refresh();
    toast(locked ? 'Camera gestures unlocked' : 'Orbit, pan and zoom locked');
  }

  function save() {
    let slot = 1;
    while (views.some(v => v.slot === slot)) slot++;
    const v = {slot, position:camera.position.toArray(), target:orbit.target.toArray(),
      aspect:camera.aspect, dimensions:{...getDimensions()}, fov:camera.fov,
      near:camera.near, far:camera.far};
    if (!validView(v)) return toast('Could not save this camera');
    if (!safeSet(STORAGE, JSON.stringify([...views, v]))) return;
    refresh();
    toast('View ' + slot + ' saved on this device');
  }

  function recall(v) {
    camera.fov = v.fov;
    camera.near = v.near;
    camera.far = v.far;
    setDimensions({...v.dimensions});
    orbit.target.fromArray(v.target);
    // Use the editor's own fit rule to adapt to new screen and panel sizes.
    camera.position.fromArray(v.position).sub(orbit.target)
      .multiplyScalar(fitDistance(camera.aspect) / fitDistance(v.aspect)).add(orbit.target);
    camera.updateProjectionMatrix();
    orbit.update();
    requestRender();
    refresh(); // synchronize the field-of-view slider
  }

  const add = btn('Save view', save);
  add.disabled = views.length === MAX_VIEWS;
  const lock = btn(locked ? 'Unlock gestures' : 'Lock gestures', toggleLock, locked);
  lock.setAttribute('aria-pressed', String(locked));
  const rows = [row(add, lock), 'Saved views · This device · ' + views.length + '/' + MAX_VIEWS];
  for (const v of views) {
    const label = 'View ' + v.slot;
    const load = btn(label + ' · ' + Math.round(v.fov) + '°', () => recall(v));
    load.setAttribute('aria-label', label);
    load.style.flex = '1';
    const remove = btn('Delete', () => {
      const confirm = btn('Confirm', () => {
        if (safeSet(STORAGE, JSON.stringify(views.filter(item => item !== v)))) refresh();
      });
      line.replaceChildren('Delete view ' + v.slot + '?', confirm, btn('Cancel', refresh));
    });
    remove.setAttribute('aria-label', 'Delete view ' + v.slot);
    const line = row(load, remove);
    rows.push(line);
  }
  return rows;
}
