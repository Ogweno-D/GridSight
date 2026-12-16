// Small geometry helpers. Static parts are later merged (see mergeStatic) to keep draw calls low: plain colours are
// baked into vertex colours so a whole group shares one material per finish. Anything animated is marked
// `userData.dynamic = true` and left as its own mesh; emissive, textured or transparent materials stay separate.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export class Kit {
  private cache = new Map<string, THREE.Material>()
  private finishes = new Map<string, THREE.MeshStandardMaterial>()
  /** Shared vertex-colour material with the same surface finish as `source` (used when merging). */
  finish(source:THREE.MeshStandardMaterial):THREE.MeshStandardMaterial {
    const key = [source.roughness, source.metalness, source.flatShading, source.side, source.polygonOffset].join('|')
    let material = this.finishes.get(key)
    if (!material) {
      material = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:source.roughness, metalness:source.metalness, flatShading:source.flatShading, side:source.side, polygonOffset:source.polygonOffset, polygonOffsetFactor:source.polygonOffsetFactor, polygonOffsetUnits:source.polygonOffsetUnits })
      this.finishes.set(key, material)
    }
    return material
  }
  /** Shared standard material per colour/finish. */
  mat(colour:string, options:{ rough?:number; metal?:number; emissive?:string; glow?:number; opacity?:number; flat?:boolean } = {}):THREE.MeshStandardMaterial {
    const key = JSON.stringify([colour, options])
    let material = this.cache.get(key) as THREE.MeshStandardMaterial | undefined
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color:colour, roughness:options.rough ?? .82, metalness:options.metal ?? 0, flatShading:options.flat ?? false,
        emissive:options.emissive ?? '#000000', emissiveIntensity:options.glow ?? 0,
        transparent:options.opacity !== undefined, opacity:options.opacity ?? 1
      })
      // Plain opaque colours can be baked into vertex colours when their group is merged.
      if (!options.glow && options.opacity === undefined) material.userData.bakeWith = this
      this.cache.set(key, material)
    }
    return material
  }
}

type V = [number, number, number]
export function box(parent:THREE.Object3D, size:V, material:THREE.Material, at:V, rotY = 0):THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
  mesh.position.set(at[0], at[1] + size[1] / 2, at[2]); mesh.rotation.y = rotY
  parent.add(mesh); return mesh
}
export function cyl(parent:THREE.Object3D, radiusTop:number, radiusBottom:number, height:number, material:THREE.Material, at:V, segments = 12):THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material)
  mesh.position.set(at[0], at[1] + height / 2, at[2]); parent.add(mesh); return mesh
}
/** A cylinder between two points (pipes, conductors, penstocks). */
export function pipe(parent:THREE.Object3D, from:THREE.Vector3, to:THREE.Vector3, radius:number, material:THREE.Material, segments = 8):THREE.Mesh {
  const length = from.distanceTo(to)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, segments), material)
  mesh.position.copy(from).add(to).multiplyScalar(.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
  parent.add(mesh); return mesh
}
/** Gable roof prism: ridge along local x. */
export function gableRoof(parent:THREE.Object3D, width:number, depth:number, rise:number, material:THREE.Material, at:V, rotY = 0):THREE.Mesh {
  const shape = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(0, rise)])
  const geometry = new THREE.ExtrudeGeometry(shape, { depth:width, bevelEnabled:false })
  geometry.translate(0, 0, -width / 2); geometry.rotateY(Math.PI / 2)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...at); mesh.rotation.y = rotY; parent.add(mesh); return mesh
}
export function dynamic<T extends THREE.Object3D>(object:T):T { object.userData.dynamic = true; return object }

/** A construction stage: build into `inner` using world coordinates, merge it, then `rise(p)` grows it up from ground level `y`. */
export interface Riser { outer:THREE.Group; inner:THREE.Group; rise(progress:number):void }
export function riser(y:number):Riser {
  const outer = dynamic(new THREE.Group()), inner = new THREE.Group()
  outer.position.y = y; inner.position.y = -y; outer.add(inner)
  const rise = (progress:number) => {
    const p = Math.max(0, Math.min(1, progress))
    outer.visible = p > 0
    outer.scale.y = p >= 1 ? 1 : Math.max(.001, 1 - (1 - p) ** 3)
  }
  return { outer, inner, rise }
}

/** Seeded PRNG so vegetation and settlement layout are identical on every load. */
export function seeded(seed:number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Merge every static mesh under `group` into one mesh per material. Dynamic subtrees are left untouched. */
export function mergeStatic(group:THREE.Object3D, shadows = true):void {
  group.updateMatrixWorld(true)
  const inverse = group.matrixWorld.clone().invert()
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const consumed:THREE.Mesh[] = []
  const visit = (object:THREE.Object3D) => {
    for (const child of [...object.children]) {
      if (child.userData.dynamic) continue
      if ((child as THREE.Mesh).isMesh && !(child as THREE.InstancedMesh).isInstancedMesh && !Array.isArray((child as THREE.Mesh).material)) {
        const mesh = child as THREE.Mesh
        const source = mesh.material as THREE.MeshStandardMaterial
        const kit = source.userData.bakeWith as Kit | undefined
        let geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
        for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geometry.deleteAttribute(name)
        const count = geometry.attributes.position.count
        if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2))
        if (kit) { const colours = new Float32Array(count * 3); for (let i = 0; i < count; i++) colours.set([source.color.r, source.color.g, source.color.b], i * 3); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3)) }
        geometry = geometry.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld))
        const target = kit ? kit.finish(source) : source
        const list = buckets.get(target) ?? []
        list.push(geometry); buckets.set(target, list)
        consumed.push(mesh)
      }
      visit(child)
    }
  }
  visit(group)
  for (const mesh of consumed) { mesh.geometry.dispose(); mesh.removeFromParent() }
  for (const [material, geometries] of buckets) {
    const merged = mergeGeometries(geometries, false)
    geometries.forEach(geometry => geometry.dispose())
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    const transparent = (material as THREE.MeshStandardMaterial).transparent
    mesh.castShadow = shadows && !transparent; mesh.receiveShadow = shadows
    group.add(mesh)
  }
}

/** Free every geometry, material and texture under `root`. */
export function disposeTree(root:THREE.Object3D):void {
  const materials = new Set<THREE.Material>()
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const material = mesh.material
    if (Array.isArray(material)) material.forEach(entry => materials.add(entry)); else if (material) materials.add(material)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose()
    material.dispose()
  }
}

/** Stripe/dot alpha texture for dashed and dotted flow paths. */
export function stripeTexture(kind:'dash' | 'dot'):THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 8
  const context = canvas.getContext('2d')!
  context.fillStyle = '#000'; context.fillRect(0, 0, 64, 8); context.fillStyle = '#fff'
  if (kind === 'dash') context.fillRect(0, 0, 38, 8); else { context.beginPath(); context.arc(16, 4, 4, 0, Math.PI * 2); context.fill() }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}
