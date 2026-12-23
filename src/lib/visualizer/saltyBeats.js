/**
 * Butterchurn submits a separate triangle fan per instance. Both Salty Beats
 * layers have flat colour, no texture and no outline. Their three outside
 * vertices are enough to draw the same triangle, in the same painter's order.
 */
export const SALTY_BEATS = "amandio c - salty beats - spiral";
const LAYERS = [2, 3];
const INSTANCES = 1014;
const CORNERS = 3;
const XYZ = 3;
const RGBA = 4;
const VERTICES = INSTANCES * CORNERS;
const batches = new WeakMap();

/** Reuse Butterchurn's shape program and buffers. Its next setupShapeBuffers resets them. */
function makeBatch(shape, original) {
  const gl = shape.gl;
  const positions = new Float32Array(VERTICES * XYZ);
  const colors = new Float32Array(VERTICES * RGBA);
  const triangle = shape.positions.subarray(XYZ, (CORNERS + 1) * XYZ);
  const tint = shape.colors.subarray(RGBA, (CORNERS + 1) * RGBA);

  return function collect(texture, sides, textured, border, thick, additive) {
    // If a future pack changes the geometry, keep Butterchurn's normal path.
    const frame = shape.mdVSShapeFrame;
    if (!frame || frame.num_inst !== INSTANCES || sides !== CORNERS || textured || border || additive) {
      return original.call(shape, texture, sides, textured, border, thick, additive);
    }
    const instance = frame.instance;
    positions.set(triangle, instance * CORNERS * XYZ);
    colors.set(tint, instance * CORNERS * RGBA);
    if (instance !== INSTANCES - 1) return;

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
    gl.drawArrays(gl.TRIANGLES, 0, VERTICES);
    gl.enableVertexAttribArray(shape.aUvLocation);
  };
}

/** Switch only this renderer's matching layers, including the outgoing half of a blend. */
export function setSpiralBatch(shapes, enabled) {
  if (!shapes) return;
  for (const index of LAYERS) {
    const shape = shapes[index];
    if (!shape || typeof shape.drawCustomShapeInstance !== "function") continue;
    let batch = batches.get(shape);
    if (!batch && !enabled) continue;
    if (!batch) {
      const original = shape.drawCustomShapeInstance;
      batch = { original, collect: makeBatch(shape, original) };
      batches.set(shape, batch);
    }
    shape.drawCustomShapeInstance = enabled ? batch.collect : batch.original;
  }
}
