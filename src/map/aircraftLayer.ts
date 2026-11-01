// MapLibre custom layer that draws the procedural aircraft on the map at its live position, sharing
// the map's WebGL context. The model is scaled to a constant on-screen size (a real 40 m airliner
// would be a pixel wide at route zoom) and floats a little above its ground track.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import maplibregl, { type CustomLayerInterface, type CustomRenderMethodInput } from 'maplibre-gl';
import { GENERIC_NARROWBODY, resolveAircraftType } from '@shared/aircraft';
import { liveryFor } from '@shared/liveries';
import type { FlightSummary } from '@shared/types';
import { animateRig, buildAircraft, type AircraftRig } from '../aircraft/procedural';

const SCREEN_PX = 190; // target on-screen length of the model

export class AircraftLayer implements CustomLayerInterface {
  id = 'aircraft-3d';
  type = 'custom' as const;
  renderingMode = '3d' as const;
  private map!: maplibregl.Map;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private rig: AircraftRig;
  private holder = new THREE.Group();
  private shadowHolder = new THREE.Group();
  private shadow: THREE.Mesh;
  private pos = { lat: 0, lon: 0, track: 0, pitch: 0, bank: 0 };
  private clock = new THREE.Clock();

  constructor(flight: FlightSummary) {
    const type = resolveAircraftType(flight.aircraft.typeCode, flight.aircraft.model) ?? GENERIC_NARROWBODY;
    this.rig = buildAircraft(type, {
      livery: liveryFor(flight.airline.icao, flight.airline.iata),
      airlineName: flight.airline.name,
      registration: flight.aircraft.registration,
    });
    // getMatrixForModel expects a Y-up model in metres: x east, y up, z south. Ours is already
    // nose +x, up +y, starboard +z, so heading east puts the starboard wing to the south.
    this.holder.add(this.rig.group);
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 48),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false, depthTest: false }),
    );
    this.shadow.renderOrder = -1;
    this.shadow.rotation.x = -Math.PI / 2; // lie flat on the ground (x–z plane)
    this.shadowHolder.add(this.shadow);
    this.scene.add(this.holder, this.shadowHolder);
    this.scene.add(new THREE.HemisphereLight('#dfe9ff', '#2a2f38', 1.1));
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(0.4, 1, 0.6);
    this.scene.add(sun);
  }

  update(p: { lat: number; lon: number; track: number; pitchDeg: number; bankDeg: number }) {
    this.pos = { lat: p.lat, lon: p.lon, track: p.track, pitch: p.pitchDeg, bank: p.bankDeg };
    this.map?.triggerRepaint();
  }

  onAdd(map: maplibregl.Map, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }

  onRemove() {
    this.rig.dispose();
    this.scene.environment?.dispose();
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const { lat, lon, track, pitch, bank } = this.pos;
    const metersPerPx = (78271.517 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, this.map.getZoom());
    const length = SCREEN_PX * metersPerPx; // metres the model should span
    const s = length / this.rig.lengthM;
    const lift = length * 0.3;

    // Yaw about up to the track (clockwise from north; the nose starts east), then the live attitude.
    const yaw = THREE.MathUtils.degToRad(90 - track);
    this.rig.group.rotation.order = 'YZX';
    this.rig.group.rotation.z = THREE.MathUtils.degToRad(pitch);
    this.rig.group.rotation.x = THREE.MathUtils.degToRad(bank);
    this.holder.rotation.y = yaw;
    this.holder.scale.setScalar(s);
    this.holder.position.set(0, lift, 0);
    this.shadowHolder.rotation.y = yaw;
    this.shadow.scale.set(length * 0.9, length * 0.4, 1);
    this.shadowHolder.position.set(0, length * 0.01, 0);

    const model = this.map.transform.getMatrixForModel([lon, lat], 0);
    const proj = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix as unknown as number[]);
    this.camera.projectionMatrix = proj.multiply(new THREE.Matrix4().fromArray(model as unknown as number[]));

    const dt = this.clock.getDelta();
    animateRig(this.rig, this.clock.elapsedTime, Math.min(dt, 0.05));
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    this.map.triggerRepaint();
  }
}
