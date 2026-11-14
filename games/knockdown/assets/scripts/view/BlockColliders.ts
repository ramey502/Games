import { BoxCollider, Collider, CylinderCollider, Node, SimplexCollider, Vec3 } from 'cc';
import { BlockSpec } from '../core/levels';
import { blockCollision } from '../core/BlockGeometry';
/** Public engine colliders only; every piece belongs to the block's single rigid body. */
export function addBlockColliders(node: Node, spec: BlockSpec): Collider[] {
  return blockCollision(spec.shape, spec.size).map((part) => {
    if (part.type === 'box') {
      const collider = node.addComponent(BoxCollider);
      collider.size = new Vec3(...part.size);
      collider.center = new Vec3(...part.center);
      return collider;
    }
    if (part.type === 'cylinder') {
      const collider = node.addComponent(CylinderCollider);
      collider.radius = part.radius;
      collider.height = part.height;
      collider.direction = 1;
      return collider;
    }
    const collider = node.addComponent(SimplexCollider);
    collider.vertex0 = new Vec3(...part.vertices[0]);
    collider.vertex1 = new Vec3(...part.vertices[1]);
    collider.vertex2 = new Vec3(...part.vertices[2]);
    collider.vertex3 = new Vec3(...part.vertices[3]);
    return collider;
  });
}
