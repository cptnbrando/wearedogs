/** Butterchurn normally submits each shape instance separately. Batch only known layers. */
const SPIRAL = "amandio c - salty beats - spiral";
const SAWTOOTH = "sawtooth grin roam";
const LAYERS = [
  { preset: SAWTOOTH, sides: 14, instances: 512 },
  { preset: SAWTOOTH, sides: 23, instances: 1024 },
  { preset: SPIRAL, sides: 3, instances: 1014 },
  { preset: SPIRAL, sides: 3, instances: 1014 },
];
const TRIANGLE_SIZE = 3;
const XYZ = 3;
const RGBA = 4;
const batches = new WeakMap();

/** Index each fan separately so adjacent polygons never share an edge. */
function fanIndices(gl, instances, stride) {
  const sides = stride - 2;
  const indices = new Uint16Array(instances * sides * TRIANGLE_SIZE);
  let offset = 0;
  for (let i = 0; i < instances; i++) {
    const center = i * stride;
    for (let j = 1; j <= sides; j++) {
      indices[offset++] = center;
      indices[offset++] = center + j;
      indices[offset++] = center + j + 1;
    }
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  return { buffer, count: indices.length };
}

/** Keep Sawtooth's centre and closing vertex for gradients. Spiral needs just the flat triangle. */
function makeBatch(shape, layer) {
  const gl = shape.gl;
  const original = shape.drawCustomShapeInstance;
  const fan = layer.preset === SAWTOOTH;
  const first = fan ? 0 : 1;
  const stride = fan ? layer.sides + 2 : layer.sides;
  const vertices = layer.instances * stride;
  const indices = fan ? fanIndices(gl, layer.instances, stride) : null;
  const positions = new Float32Array(vertices * XYZ);
  const colors = new Float32Array(vertices * RGBA);
  const polygon = shape.positions.subarray(first * XYZ, (first + stride) * XYZ);
  const tint = shape.colors.subarray(first * RGBA, (first + stride) * RGBA);

  function collect(texture, sides, textured, border, thick, additive) {
    // If a future pack changes the geometry, keep Butterchurn's normal path.
    const frame = shape.mdVSShapeFrame;
    if (!frame || frame.num_inst !== layer.instances || sides !== layer.sides || textured || border || additive) {
      return original.call(shape, texture, sides, textured, border, thick, additive);
    }
    const instance = frame.instance;
    positions.set(polygon, instance * stride * XYZ);
    colors.set(tint, instance * stride * RGBA);
    if (instance !== layer.instances - 1) return;

    gl.useProgram(shape.shaderProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.positionVertexBuf);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(shape.aPosLocation, XYZ, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.colorVertexBuf);
    gl.bufferData(gl.ARRAY_BUFFER, colors, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(shape.aColorLocation, RGBA, gl.FLOAT, false, 0, 0);
    // The original UV buffer only fits one fan.
    gl.disableVertexAttribArray(shape.aUvLocation);
    gl.uniform1f(shape.texturedLoc, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindSampler(0, shape.mainSampler);
    gl.uniform1i(shape.textureLoc, 0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (indices) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices.buffer);
      gl.drawElements(gl.TRIANGLES, indices.count, gl.UNSIGNED_SHORT, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    } else {
      gl.drawArrays(gl.TRIANGLES, 0, vertices);
    }
    gl.enableVertexAttribArray(shape.aUvLocation);
  }
  return { original, collect, indices };
}

/** Match both halves of a crossfade and restore normal drawing for other presets. */
export function setShapeBatches(shapes, name) {
  if (!shapes) return;
  LAYERS.forEach((layer, index) => {
    const shape = shapes[index];
    if (!shape || typeof shape.drawCustomShapeInstance !== "function") return;
    let batch = batches.get(shape);
    if (name !== layer.preset) {
      if (batch) shape.drawCustomShapeInstance = batch.original;
      return;
    }
    if (!batch) {
      batch = makeBatch(shape, layer);
      batches.set(shape, batch);
    }
    shape.drawCustomShapeInstance = batch.collect;
  });
}

/** Release the index buffers owned by the batches when the visualizer closes. */
export function disposeShapeBatches(shapes) {
  if (!shapes) return;
  for (const shape of shapes) {
    const batch = batches.get(shape);
    if (!batch) continue;
    shape.drawCustomShapeInstance = batch.original;
    if (batch.indices) shape.gl.deleteBuffer(batch.indices.buffer);
    batches.delete(shape);
  }
}
