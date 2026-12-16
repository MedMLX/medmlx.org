// The original SynthSeg still stays in place until the first interaction.
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
uniform mat4 rotation;
uniform vec4 frame;
out vec3 n;
out vec3 rgb;
void main() {
  vec3 p = mat3(rotation) * position;
  gl_Position = vec4((p.xy - frame.xy) * frame.zw, -.5 * p.z, 1.);
  n = mat3(rotation) * normal;
  rgb = pow(color, vec3(1.9));
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 n;
in vec3 rgb;
out vec4 pixel;
void main() {
  vec3 N = normalize(n);
  vec3 key = normalize(vec3(-.7, .75, .72));
  float diffuse = max(dot(N, key), 0.);
  float fill = max(dot(N, normalize(vec3(.84, .4, .4))), 0.);
  float rim = max(dot(N, normalize(vec3(.6, .65, -.5))), 0.);
  float bounce = max(dot(N, normalize(vec3(-.8, -.4, -.6))), 0.);
  vec3 light = vec3(.28) + diffuse * vec3(.77, .69, .64)
    + fill * vec3(.15, .21, .26) + rim * vec3(.46, .63, .98)
    + bounce * vec3(.40, .19, .10);
  float highlight = max(dot(N, normalize(key + vec3(0,0,1))), 0.);
  vec3 gloss = vec3(.075 * pow(highlight, 26.) + .21 * pow(highlight, 270.));
  pixel = vec4(rgb * sqrt(light) + gloss, 1.);
}`;

// A drag across the full canvas width turns the brain TURN degrees.
const TURN = 180;
// A flick coasts like a heavy body on a smooth bearing. Its speed w, in degrees
// per ms, follows dw/dt = -(w + FRICTION) / GLIDE: drag in proportion to speed,
// plus a little constant friction that brings it to a soft stop. A quick flick
// coasts about 8 seconds. MAX_SPIN caps a throw near three turns a second.
const GLIDE = 3000;
const FRICTION = 0.03;
const MAX_SPIN = 1;
// The release velocity averages the last SAMPLE ms of motion. A pointer held
// still for HOLD ms before letting go leaves the brain where it is.
const SAMPLE = 50;
const HOLD = 80;

/**
 * Turn about the center of the brain's bounding box at one scale for every view,
 * so the brain never zooms or slides as it turns. The scale fits the hull point
 * farthest from that center, which bounds the silhouette from any side. In the
 * 4:3 view this is 0.819 of the scale that fits the side view, which the poster
 * matches (`.cortex img` in styles.css).
 */
function framing(hull) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < hull.length; i++) {
    low[i % 3] = Math.min(low[i % 3], hull[i]);
    high[i % 3] = Math.max(high[i % 3], hull[i]);
  }
  const [cx, cy, cz] = low.map((value, axis) => (value + high[axis]) / 2);
  let radius = 0;
  for (let i = 0; i < hull.length; i += 3) radius = Math.max(radius, Math.hypot(hull[i] - cx, hull[i + 1] - cy, hull[i + 2] - cz));
  return (matrix, aspect) => {
    const scale = 0.98 * Math.min(1, aspect) / radius;
    const x = matrix[0] * cx + matrix[4] * cy + matrix[8] * cz;
    const y = matrix[1] * cx + matrix[5] * cy + matrix[9] * cz;
    return [x, y, scale / aspect, scale];
  };
}

function renderer(gl, data) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  const rotation = gl.getUniformLocation(program, 'rotation');
  const frame = gl.getUniformLocation(program, 'frame');

  // render_synthseg.py stores the hull, interleaved vertices and delta-coded indices.
  const [hullSize, count] = new Uint32Array(data, 0, 2);
  const hull = new Float32Array(data, 8, hullSize * 3);
  const vertices = new Uint8Array(data, 8 + hull.byteLength, count * 12);
  const indices = new Uint32Array(data, vertices.byteOffset + vertices.byteLength);
  for (let i = 1; i < indices.length; i++) indices[i] += indices[i - 1];
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const [slot, type, offset] of [[0, gl.SHORT, 0], [1, gl.BYTE, 6], [2, gl.UNSIGNED_BYTE, 9]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 3, type, true, 12, offset);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  const fit = framing(hull);
  return orientation => {
    const matrix = orientation.toFloat32Array();
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(rotation, false, matrix);
    gl.uniform4fv(frame, fit(matrix, gl.canvas.width / gl.canvas.height));
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
  };
}

export async function setupCortex(canvas, signal) {
  if (!globalThis.DecompressionStream) return;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) return;
  signal.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext());
  const response = await fetch(canvas.dataset.src, { signal });
  if (!response.ok) throw new Error(`Surface request failed (${response.status})`);
  const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (signal.aborted) return;
  const draw = renderer(gl, data);
  const poster = canvas.previousElementSibling;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let orientation = new DOMMatrix();
  let drag = null;
  // Angular velocity about the screen x and y axes, in degrees per ms, left by a flick.
  let spin = null;
  let last = 0;
  let frame = 0;
  let visible = false;

  function paint(time) {
    frame = 0;
    if (!visible || document.hidden || !canvas.clientWidth) return;
    // Resizing clears the drawing buffer. Resize only when needed, in the same
    // frame as the draw, so switching back from the MRI never blanks the view.
    const ratio = Math.min(devicePixelRatio, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (spin) {
      // Solve the coast exactly over the frame, up to the moment it stops, so the
      // glide is the same at any frame rate. Cap the step when a frame stalls.
      const elapsed = Math.max(0, Math.min(time - last, 50));
      const speed = Math.hypot(spin.x, spin.y);
      const step = Math.min(elapsed, GLIDE * Math.log1p(speed / FRICTION));
      const decay = Math.exp(-step / GLIDE);
      const turn = (speed + FRICTION) * GLIDE * (1 - decay) - FRICTION * step;
      const next = (speed + FRICTION) * decay - FRICTION;
      orientation.preMultiplySelf(new DOMMatrix().rotateAxisAngle(spin.x, spin.y, 0, turn));
      spin = step < elapsed || next <= 0 ? null : { x: spin.x * next / speed, y: spin.y * next / speed };
      last = time;
      if (spin) frame = requestAnimationFrame(paint);
    }
    if (!orientation.isIdentity) draw(orientation);
    canvas.classList.toggle('rotated', !orientation.isIdentity);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = performance.now();
    if (visible && !document.hidden) frame = requestAnimationFrame(paint);
  }
  const resize = new ResizeObserver(refresh);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  observer.observe(canvas);
  resize.observe(canvas);
  document.addEventListener('visibilitychange', refresh, { signal });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    resize.disconnect();
    cancelAnimationFrame(frame);
  });
  canvas.addEventListener('webglcontextlost', () => {
    canvas.hidden = true;
    poster.removeAttribute('aria-hidden');
  }, { signal });

  // Rotate about screen axes so each new drag follows the pointer even upside down.
  // Pressing catches a gliding brain; letting go mid-motion throws it.
  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false, trail: [[event.timeStamp, event.clientX, event.clientY]] };
    spin = null;
    canvas.classList.add('dragging');
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    const distance = Math.hypot(dx, dy);
    if (!distance || (!drag.moving && distance < 4)) return;
    drag.moving = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    // Keep one sample at or before the window's start, so the release velocity
    // averages a full SAMPLE ms of motion rather than one jittery step.
    const { trail } = drag;
    trail.push([event.timeStamp, event.clientX, event.clientY]);
    while (trail.length > 2 && event.timeStamp - trail[1][0] >= SAMPLE) trail.shift();
    orientation.preMultiplySelf(new DOMMatrix().rotateAxisAngle(dy, dx, 0, TURN * distance / canvas.clientWidth));
    refresh();
  }, { signal });
  /** The angular velocity a release leaves behind, or null when the pointer had stopped. */
  function fling(time) {
    const [start, x0, y0] = drag.trail[0];
    const [moved, x1, y1] = drag.trail.at(-1);
    if (motion.matches || time - moved > HOLD || time <= start) return null;
    const scale = TURN / canvas.clientWidth / (time - start);
    const x = (y1 - y0) * scale, y = (x1 - x0) * scale;
    const speed = Math.hypot(x, y);
    if (!speed) return null;
    const cap = Math.min(1, MAX_SPIN / speed);
    return { x: x * cap, y: y * cap };
  }
  function end(event) {
    if (event.pointerId !== drag?.id) return;
    if (event.type === 'pointerup' && drag.moving) {
      spin = fling(event.timeStamp);
      refresh();
    }
    drag = null;
    canvas.classList.remove('dragging');
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, end, { signal });
  canvas.addEventListener('keydown', event => {
    const steps = { ArrowLeft: [0, -10], ArrowRight: [0, 10], ArrowUp: [-10, 0], ArrowDown: [10, 0] };
    if (event.key === 'Home') orientation = new DOMMatrix();
    else if (Object.hasOwn(steps, event.key)) orientation.preMultiplySelf(new DOMMatrix().rotate(...steps[event.key], 0));
    else return;
    spin = null;
    refresh();
    event.preventDefault();
  }, { signal });
  poster.setAttribute('aria-hidden', 'true');
  canvas.hidden = false;
}
