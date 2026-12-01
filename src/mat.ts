import * as THREE from 'three';

/**
 * Creates a 6m x 6m gray grappling mat with top surface at y = 0.
 */
export function createGrayMat(sizeMeters = 6): THREE.Group {
  const matGroup = new THREE.Group();
  const thickness = 0.05;

  const matGeometry = new THREE.BoxGeometry(sizeMeters, thickness, sizeMeters);
  const matMaterial = new THREE.MeshStandardMaterial({
    color: 0x767b84,
    roughness: 0.82,
    metalness: 0.04,
  });

  const matMesh = new THREE.Mesh(matGeometry, matMaterial);
  matMesh.position.y = -thickness / 2;
  matMesh.receiveShadow = true;
  matGroup.add(matMesh);

  // Subtle dark border trim around the mat
  const borderWidth = 0.08;
  const borderGeometry = new THREE.BoxGeometry(
    sizeMeters + borderWidth * 2,
    thickness * 0.96,
    sizeMeters + borderWidth * 2,
  );
  const borderMaterial = new THREE.MeshStandardMaterial({
    color: 0x52565e,
    roughness: 0.85,
    metalness: 0.05,
  });
  const borderMesh = new THREE.Mesh(borderGeometry, borderMaterial);
  borderMesh.position.y = -thickness / 2 - 0.001;
  borderMesh.receiveShadow = true;
  matGroup.add(borderMesh);

  // Subtle mat panel seams (1m x 1m tiles)
  const grid = new THREE.GridHelper(sizeMeters, sizeMeters, 0x5e636b, 0x676c75);
  grid.position.y = 0.001;
  if (Array.isArray(grid.material)) {
    for (const m of grid.material) {
      m.transparent = true;
      m.opacity = 0.45;
    }
  } else {
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
  }
  matGroup.add(grid);

  return matGroup;
}
