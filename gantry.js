import * as THREE from 'three';

export function setupGantry(model, camera, canvas, controls, travel, render) {
  const slide = model.getObjectByName('LongSlide');
  const head = model.getObjectByName('CrossSlide');
  const moveButton = document.querySelector('#gantry-mode');
  const position = document.querySelector('#gantry-position');
  function part(originalName) {
    let found;
    model.traverse(node => { if (node.userData.name === originalName) found = node; });
    if (!found) throw new Error('Missing part: ' + originalName);
    return found;
  }
  model.updateMatrixWorld(true);
  const bounds = node => new THREE.Box3().setFromObject(node, true);
  const guide = bounds(part('Room-side flat bar'));
  const plate = bounds(part('Room-side end plate'));
  const opposite = bounds(part('Wall-side end plate'));
  const carriage = bounds(head);
  // At level, the frame X axis is world X. Cross-slide local X points along world -Z.
  const minX = guide.min.x - plate.min.x + .001;
  const maxX = guide.max.x - plate.max.x - .001;
  const minY = carriage.max.z - plate.min.z + .001;
  const maxY = carriage.min.z - opposite.max.z - .001;
  const surface = bounds(part('Far plywood panel')).max.y;
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0,1,0), -surface);
  const pointer = new THREE.Vector2();
  let drag, moveMode = false;
  function setMode(on) {
    moveMode = on;
    moveButton.setAttribute('aria-pressed', String(on));
    canvas.style.cursor = on ? 'grab' : '';
  }
  function readout() {
    position.textContent = 'X ' + Math.round((slide.position.x-minX)*1000) +
      ' · Y ' + Math.round((head.position.x-minY)*1000) + ' mm';
  }
  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(2*(event.clientX-rect.left)/rect.width-1, 1-2*(event.clientY-rect.top)/rect.height);
    ray.setFromCamera(pointer, camera);
  }
  function intersect() {
    if (Math.abs(ray.ray.direction.y) < .07) return null;
    return ray.ray.intersectPlane(plane, new THREE.Vector3());
  }
  function end() {
    if (!drag) return;
    if (canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = null;
    controls.enabled = true;
    canvas.style.cursor = moveMode ? 'grab' : '';
  }
  moveButton.addEventListener('click', () => setMode(!moveMode));
  travel.addEventListener('input', () => {
    moveButton.disabled = travel.valueAsNumber !== 0;
    if (moveButton.disabled) { end(); setMode(false); }
  });
  canvas.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 || event.shiftKey ||
        event.ctrlKey || travel.valueAsNumber !== 0) return;
    aim(event);
    const hit = ray.intersectObject(model,true)[0];
    let node = hit?.object;
    while (node && node !== slide) node = node.parent;
    if (!moveMode && !node) return;
    event.stopImmediatePropagation();
    plane.constant = -(node && hit ? hit.point.y : surface);
    drag = {id:event.pointerId, point:intersect(), x:event.clientX, y:event.clientY,
      long:slide.position.x, cross:head.position.x};
    canvas.setPointerCapture(event.pointerId);
    controls.enabled = false;
    canvas.style.cursor = 'grabbing';
  },true);
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    aim(event);
    const point = intersect();
    let dx, dz;
    if (point && drag.point) {
      dx = point.x-drag.point.x;
      dz = point.z-drag.point.z;
    } else {
      // Near edge-on, a horizontal plane can't resolve motion in depth.
      const right = new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
      const len = Math.hypot(right.x,right.z) || 1;
      const scale = 2*camera.position.distanceTo(controls.target)*
        Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/canvas.clientHeight;
      const u=(event.clientX-drag.x)*scale/len, v=(event.clientY-drag.y)*scale/len;
      dx = u*right.x-v*right.z; dz = u*right.z+v*right.x;
    }
    slide.position.x = THREE.MathUtils.clamp(drag.long+dx,minX,maxX);
    head.position.x = THREE.MathUtils.clamp(drag.cross-dz,minY,maxY);
    readout(); render();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type, event => { if (drag?.id === event.pointerId) end(); });
  }
  moveButton.disabled = false;
  readout();
}
