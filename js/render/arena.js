import * as THREE from 'three';
import { towerPosition } from '../config.js';
import { DeployVeil, PlacementMarker } from './env/decals.js';
import { createEntityView } from './models/index.js';
import { IDLE_STATE } from './models/kit.js';
import { islandOutline, buildRockGeometry, buildTurfGeometry } from './env/island.js';
import { fieldMaterial, setCourtResolution } from './env/turf.js';
import { RiftView } from './env/water.js';
import { buildProps } from './env/props.js';
import { petals, valley } from './env/highlands.js';

// A single flag strip and a single light material can have many users.
function disposeScenery(group) {
  group.removeFromParent();
  const resources = new Set();
  group.traverse(o => {
    if (o.isInstancedMesh) resources.add(o);
    if (o.geometry) resources.add(o.geometry);
    if (o.material) resources.add(o.material);
  });
  for (const resource of resources) resource.dispose();
}

export class ArenaView {
  constructor(stage) {
    this.stage = stage;
    this.time = {value:0};
    this.root = new THREE.Group();
    this.root.name = 'Highlands';
    stage.scene.background = new THREE.Color(0x397dae);
    this.sky = valley();
    const outline = islandOutline();
    this.field = fieldMaterial(stage.renderer,this.time,stage.quality === 'low');
    const ground = new THREE.Mesh(buildTurfGeometry(outline),this.field);
    ground.name = 'Inlaid court';
    ground.receiveShadow = true;
    const cliffs = new THREE.Mesh(buildRockGeometry(outline).geometry,
      new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94,color:0xc2cada}));
    const river = new RiftView(this.time);
    this.root.add(this.sky,cliffs,ground,river.group);

    this.preview = new THREE.Group();
    this.previewViews = [];
    this.previewState = { ...IDLE_STATE };
    this.veil = new DeployVeil(this.time);
    this.marker = new PlacementMarker(this.time);
    this.root.add(this.preview,this.veil.mesh,this.marker.mesh);
    this.setQuality(stage.quality);
    stage.scene.add(this.root);
  }

  setQuality(quality) {
    if (quality === this.quality) return;
    const low = quality === 'low';
    if (!this.scenery || low !== (this.quality === 'low')) {
      if (this.scenery) {
        disposeScenery(this.scenery);
        setCourtResolution(this.field,this.stage.renderer,low);
      }
      this.scenery = buildProps({timeUniform:this.time,low});
      this.scenery.add(petals(this.time,low));
      this.root.add(this.scenery);
    }
    this.quality = quality;
    // ModelView manages shared geometry and shader pools separately.
    for (const view of this.previewViews) view.dispose();
    this.preview.clear();
    this.previewViews.length = 0;
    for (const team of [0,1]) for (const slot of ['left','right','citadel']) {
      const view = createEntityView(slot === 'citadel' ? 'citadel' : 'spire',team);
      const p = towerPosition(team,slot);
      view.root.position.set(p.x,0,p.z);
      view.root.rotation.y = team === 0 ? Math.PI : 0;
      view.update(0,IDLE_STATE);
      this.preview.add(view.root);
      this.previewViews.push(view);
    }
  }

  update(dt,time) {
    if (!this.stage.reducedMotion) this.time.value = time % 3600;
    this.preview.visible = this.stage.mode === 'menu';
    const {aspect,focus} = this.sky.material.uniforms;
    aspect.value = this.stage.width/this.stage.height;
    focus.value += ((this.preview.visible ? 0 : 1)-focus.value)*(1-Math.exp(-4*dt));
    if (this.preview.visible) {
      this.previewState.time = this.time.value;
      for (const view of this.previewViews) view.update(dt,this.previewState);
    }
    this.veil.update(dt);
  }

  showDeployZone(zone) { this.veil.set(zone); }
  setMarker(marker) { this.marker.set(marker); }

  dispose() {
    for (const v of this.previewViews) v.dispose();
    this.root.remove(this.preview);
    disposeScenery(this.root);
  }
}
