import type { BufferGeometry, Material, Object3D, Texture } from "three";
import { Group, Mesh } from "three";

/** A piece of the scene that owns its GPU resources. */
export class Part {
  readonly group = new Group();
  private readonly owned = new Set<{ dispose(): void }>();

  add(geometry: BufferGeometry, material: Material, renderOrder = 0): Mesh {
    this.owned.add(geometry);
    this.owned.add(material);
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = renderOrder;
    this.group.add(mesh);
    return mesh;
  }

  own<T extends Texture | Material | BufferGeometry>(resource: T): T {
    this.owned.add(resource);
    return resource;
  }

  addObject(object: Object3D): void {
    this.group.add(object);
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
  }
}
