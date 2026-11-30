import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export class Player {
  constructor(scene, physics, input, camera) {
    this.scene = scene;
    this.physics = physics;
    this.input = input;
    this.camera = camera;
    this.velocityY = 0;
    this.grounded = true;
    this.facing = 0;
    this.walkTime = 0;
    this.controller = physics.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);
    this.controller.setAutostep(0.35, 0.2, true);
    this.controller.setSnapToGround(0.25);

    this.body = physics.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1.05, 2)
    );
    this.collider = physics.createCollider(
      RAPIER.ColliderDesc.capsule(0.48, 0.34).setFriction(0),
      this.body
    );
    this.visual = this.createBear();
    scene.add(this.visual);
    this.target = new THREE.Vector3();
    this.cameraPosition = new THREE.Vector3(0, 3.5, 8);
    this.lookTarget = new THREE.Vector3();
  }

  createBear() {
    const group = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: '#a97855', roughness: 0.92 });
    const cream = new THREE.MeshStandardMaterial({ color: '#ead2b7', roughness: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: '#382c2a', roughness: 0.8 });
    const pink = new THREE.MeshStandardMaterial({ color: '#e9a5a8', roughness: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.48, 5, 12), fur);
    body.position.y = 0.82; body.castShadow = true; group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 20, 16), fur);
    head.position.set(0, 1.52, 0.02); head.castShadow = true; group.add(head);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), fur);
      ear.position.set(side * 0.36, 1.88, 0.02); ear.castShadow = true; group.add(ear);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), pink);
      inner.position.set(side * 0.36, 1.91, 0.13); group.add(inner);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), dark);
      eye.position.set(side * 0.17, 1.57, 0.445); group.add(eye);
    }
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), cream);
    muzzle.scale.set(1.15, 0.72, 0.72); muzzle.position.set(0, 1.39, 0.42); group.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), dark);
    nose.position.set(0, 1.43, 0.56); group.add(nose);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), cream);
    belly.scale.set(1, 1.1, 0.35); belly.position.set(0, 0.78, 0.32); group.add(belly);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), fur);
      arm.position.set(side * 0.43, 0.94, 0.02); arm.castShadow = true; group.add(arm);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), fur);
      foot.scale.set(0.9, 0.65, 1.2); foot.position.set(side * 0.22, 0.19, 0.08); foot.castShadow = true; group.add(foot);
    }
    group.userData.body = body;
    return group;
  }

  update(dt) {
    const move = this.input.movement();
    const moving = Math.hypot(move.x, move.z) > 0.01;
    const speed = this.input.running ? 7.2 : 4.2;
    const sin = Math.sin(this.input.yaw), cos = Math.cos(this.input.yaw);
    const worldX = move.x * cos + move.z * sin;
    const worldZ = move.z * cos - move.x * sin;
    const translation = { x: worldX * speed * dt, y: 0, z: worldZ * speed * dt };

    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.velocityY < 0) this.velocityY = -0.5;
    if (this.input.jumping && this.grounded) this.velocityY = 6.4;
    this.velocityY -= 18 * dt;
    translation.y = this.velocityY * dt;

    this.controller.computeColliderMovement(this.collider, translation);
    const corrected = this.controller.computedMovement();
    const current = this.body.translation();
    const next = { x: current.x + corrected.x, y: current.y + corrected.y, z: current.z + corrected.z };
    this.body.setNextKinematicTranslation(next);
    this.grounded = this.controller.computedGrounded();

    if (moving) {
      this.facing = Math.atan2(worldX, worldZ);
      this.walkTime += dt * (this.input.running ? 13 : 9);
    }
    this.visual.rotation.y = THREE.MathUtils.damp(this.visual.rotation.y, this.facing, 12, dt);
    const bob = moving && this.grounded ? Math.abs(Math.sin(this.walkTime)) * 0.055 : 0;
    this.visual.position.set(next.x, next.y - 1.05 + bob, next.z);
    this.visual.userData.body.scale.y = 1 + bob * 0.4;

    const distance = 7.5;
    const desired = new THREE.Vector3(
      next.x + Math.sin(this.input.yaw) * distance,
      next.y + 3.1 + this.input.pitch * 2,
      next.z + Math.cos(this.input.yaw) * distance
    );
    this.camera.position.lerp(desired, 1 - Math.exp(-7 * dt));
    this.lookTarget.set(next.x, next.y + 1.1, next.z);
    this.camera.lookAt(this.lookTarget);
  }

  syncVisual() {
    // Kept as a separate hook so animation and network interpolation can be added cleanly.
  }
}
