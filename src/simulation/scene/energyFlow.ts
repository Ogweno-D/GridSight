// Animated energy/data flow along a path: glowing beads plus a translucent "illuminated path" tube.
// Bead density follows a 0..1 intensity set from the simulation model; the animation itself is illustrative.
import * as THREE from 'three'
import { stripeTexture } from './kit'

export interface FlowOptions { colour:string; maxBeads?:number; speed?:number; bead?:number; tube?:number; style?:'solid' | 'dashed' | 'dotted'; bidirectional?:boolean; baseOpacity?:number }

export class EnergyFlow {
  readonly group = new THREE.Group()
  private readonly lut:THREE.Vector3[]
  private readonly beads:THREE.InstancedMesh
  private readonly tubeMaterial:THREE.MeshBasicMaterial
  private readonly texture?:THREE.Texture
  private readonly length:number
  private readonly max:number
  private readonly speed:number
  private readonly bidirectional:boolean
  private readonly baseOpacity:number
  private readonly tube:THREE.Mesh
  private readonly tubeIndexCount:number
  private revealed = 1
  private intensity = 0
  private target = 0
  private direction = 1
  private offset = Math.random()
  private readonly matrix = new THREE.Matrix4()
  private readonly scale = new THREE.Vector3()
  private readonly quaternion = new THREE.Quaternion()

  constructor(points:THREE.Vector3[], options:FlowOptions) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
    this.length = curve.getLength()
    this.lut = curve.getSpacedPoints(Math.max(32, Math.round(this.length * 6)))
    this.max = options.maxBeads ?? Math.max(4, Math.round(this.length / 1.6))
    this.speed = options.speed ?? 5
    this.bidirectional = options.bidirectional ?? false
    this.baseOpacity = options.baseOpacity ?? .16
    this.group.userData.dynamic = true
    if (options.style === 'dashed' || options.style === 'dotted') {
      this.texture = stripeTexture(options.style === 'dashed' ? 'dash' : 'dot')
      this.texture.repeat.set(this.length / (options.style === 'dashed' ? 1.7 : .9), 1)
    }
    this.tubeMaterial = new THREE.MeshBasicMaterial({ color:options.colour, transparent:true, opacity:0, depthWrite:false, toneMapped:false, alphaMap:this.texture ?? null })
    const tube = this.tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, Math.round(this.length * 3)), options.tube ?? .09, 6, false), this.tubeMaterial)
    this.tubeIndexCount = tube.geometry.index?.count ?? 0
    tube.renderOrder = 2
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(options.bead ?? .2, 10, 8), new THREE.MeshBasicMaterial({ color:options.colour, toneMapped:false, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false }), this.max)
    this.beads.frustumCulled = false
    this.beads.renderOrder = 3
    this.group.add(tube, this.beads)
    this.group.visible = false
  }

  /** Target intensity 0..1 (0 hides the flow) and direction (1 = along the path, -1 = reverse). */
  set(intensity:number, direction = 1):void { this.target = Math.max(0, Math.min(1, intensity)); this.direction = direction }

  /** Shows only the first `fraction` of the path (a route drawing itself during the walkthrough). 1 = whole path. */
  reveal(fraction:number):void {
    const next = Math.max(0, Math.min(1, fraction))
    if (next === this.revealed) return
    this.revealed = next
    // Tube indices run along the path (6 per radial segment per step), so a draw range reveals it from the start.
    const step = this.tubeIndexCount / Math.max(1, (this.tube.geometry as THREE.TubeGeometry).parameters.tubularSegments)
    this.tube.geometry.setDrawRange(0, next >= 1 ? Infinity : Math.floor(next * this.tubeIndexCount / step) * step)
  }

  update(dt:number, animate:boolean):void {
    this.intensity += (this.target - this.intensity) * Math.min(1, dt * 3)
    if (this.target === 0 && this.intensity < .02) this.intensity = 0
    this.group.visible = this.intensity > 0
    if (!this.group.visible) return
    if (animate) this.offset = (this.offset + dt * this.speed / this.length) % 1
    if (this.texture && animate) this.texture.offset.x -= dt * this.speed * .45 * this.direction
    this.tubeMaterial.opacity = this.baseOpacity + .32 * this.intensity
    const count = Math.max(1, Math.round(this.max * (.25 + .75 * this.intensity)))
    const last = this.lut.length - 1
    for (let i = 0; i < this.max; i++) {
      if (i >= count) { this.matrix.makeScale(0, 0, 0); this.beads.setMatrixAt(i, this.matrix); continue }
      const reverse = this.bidirectional ? i % 2 === 1 : this.direction < 0
      let u = (this.offset + i / count) % 1
      if (reverse) u = 1 - u
      if (u > this.revealed) { this.matrix.makeScale(0, 0, 0); this.beads.setMatrixAt(i, this.matrix); continue }
      const position = this.lut[Math.round(u * last)]
      const size = Math.min(1, Math.sin(Math.PI * u) * 4) * (.7 + .3 * this.intensity)
      this.matrix.compose(position, this.quaternion, this.scale.setScalar(Math.max(0, size)))
      this.beads.setMatrixAt(i, this.matrix)
    }
    this.beads.instanceMatrix.needsUpdate = true
  }
}
