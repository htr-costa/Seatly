import {
  BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  type ShaderMaterial,
} from "three";
import type { Part } from "../part";

type Attributes = Record<string, readonly [size: number, values: readonly number[]]>;

/** One draw call for many copies of a small shape, each with its own attributes. */
export function instances(
  part: Part,
  unit: { index: readonly number[]; attributes: Attributes },
  copies: { count: number; attributes: Attributes },
  material: ShaderMaterial,
  renderOrder = 0,
): Mesh {
  const g = part.own(new InstancedBufferGeometry());
  for (const [name, [size, values]] of Object.entries(unit.attributes)) {
    g.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  }
  for (const [name, [size, values]] of Object.entries(copies.attributes)) {
    g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(values), size));
  }
  g.setIndex([...unit.index]);
  g.instanceCount = copies.count;
  const mesh = new Mesh(g, part.own(material));
  // The shape stands at the origin until the shader places it.
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = renderOrder;
  part.addObject(mesh);
  return mesh;
}
