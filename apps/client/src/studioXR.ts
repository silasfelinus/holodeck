import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, WebXRExperienceHelper, WebXRState } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { StudioXRControls } from '../../../packages/hidden-worlds/studio-xr-controls.ts'

/** Opt-in immersed spectator, anchored to the authored virtual stage, not an actual room scan. */
export function studioXR(scene: Scene, canvas: HTMLCanvasElement, button: HTMLButtonElement, status: HTMLElement, changed: (active:boolean) => void, canEnter:()=>boolean) {
  let helper: WebXRExperienceHelper | undefined, disposed = false
  let largerText=false, highContrast=false
  let active = false, sign: ReturnType<typeof makeSign> | undefined
  const mapping = new StudioXRControls()
  const unavailable = () => { status.textContent = 'Immersive VR is unavailable here. Keyboard, touch and standard gamepads still work.' }
  const ending = () => { if(helper?.state === WebXRState.IN_XR) void helper.exitXRAsync().catch(()=>{}) }
  void (async () => {
    try {
      if (!await navigator.xr?.isSessionSupported('immersive-vr')) { unavailable(); return }
      const instance = await WebXRExperienceHelper.CreateAsync(scene)
      if(disposed) { instance.dispose(); return }
      helper = instance
      instance.onInitialXRPoseSetObservable.add(camera => {
        // Stage faces the seated viewer. The headset supplies actual eye height and all head motion.
        camera.position.set(0,0,-3.4)
        camera.rotationQuaternion.set(0,0,0,1)
        camera.compensateOnFirstFrame = true
      })
      instance.onStateChangedObservable.add(state => {
        button.disabled = state === WebXRState.ENTERING_XR || state === WebXRState.EXITING_XR
        if (state !== WebXRState.IN_XR && state !== WebXRState.NOT_IN_XR) return
        active = state === WebXRState.IN_XR
        if (active) { instance.camera.compensateOnFirstFrame = false; sign ??= makeSign(scene); sign.appearance(largerText,highContrast) }
        sign?.panel.setEnabled(active)
        button.textContent = active ? 'Leave VR' : 'Enter VR'
        canvas.dataset.studioXR = active ? 'vr' : 'flat'
        status.textContent = active ? 'VR active. Use the controls card in the stage.' : 'Launch seated VR or keep playing in the browser.'
        changed(active)
        if (!active) button.focus({ preventScroll: true })
      })
      button.hidden = false
      button.disabled = false
      status.textContent = 'Launch seated VR or keep playing in the browser.'
      button.onclick = () => {
        if (active) { ending(); return }
        if (instance.state !== WebXRState.NOT_IN_XR) return
        if (!canEnter()) { status.textContent = 'Close the layout editor or rehearsal before entering VR.'; return }
        void instance.enterXRAsync('immersive-vr','local-floor',undefined,{requiredFeatures:['local-floor']})
          .catch(() => { status.textContent = 'Could not start VR. Try again or keep playing without a headset.'; button.disabled = false })
      }
    } catch { unavailable() }
  })()
  return {
    get active() { return active },
    read() {
      const manager = helper?.sessionManager, frame = manager?.currentFrame
      const visible = manager?.session?.visibilityState === 'visible'
      const tracked = !!(active && visible && manager?.referenceSpace && frame?.getViewerPose(manager.referenceSpace))
      const result = mapping.sample([...(manager?.session?.inputSources ?? [])],tracked)
      if(active) canvas.dataset.studioXRControllers=String(result.controllers)
      else delete canvas.dataset.studioXRControllers
      return active ? result : undefined
    },
    ending,
    hint: (text:string, title?:string) => sign?.hint(text, title),
    appearance(large:boolean, contrast:boolean) { largerText=large;highContrast=contrast;sign?.appearance(large,contrast) },
    dispose() { disposed = true; ending(); helper?.dispose(); sign?.dispose() },
  }
}

function makeSign(scene: Scene) {
  const panel = MeshBuilder.CreatePlane('Seated VR controls',{width:1.04,height:.52},scene)
  panel.position.set(1.63,1.46,-.8)
  panel.isPickable = false
  const image = new DynamicTexture('Seated VR controls',{width:768,height:384},scene,false)
  const material = new StandardMaterial('Seated VR controls',scene)
  material.disableLighting = true
  material.emissiveTexture = image
  // The picture is the light; a white glow on top of it washes the words out.
  material.diffuseColor = Color3.Black(); material.specularColor = Color3.Black(); material.emissiveColor = Color3.Black()
  panel.material = material
  const ctx = image.getContext()
  let shown: string | undefined, named = 'Cat Room', largerText=false, highContrast=false
  const hint = (text:string, title = 'Cat Room') => {
    if (text===shown && title===named) return
    shown=text; named=title
    ctx.fillStyle=highContrast?'#000':'#142036'; ctx.fillRect(0,0,768,384)
    ctx.fillStyle='#ffcf80'; ctx.font=largerText?'bold 50px sans-serif':'bold 44px sans-serif'; ctx.fillText(named.toUpperCase() + (named==='Cat Room' ? ' · PLAY ANYWHERE' : ''),30,64,708)
    ctx.fillStyle='#fff'; ctx.font=largerText?'40px sans-serif':'34px sans-serif'
    const rows=['Right stick: move   •   Right trigger / A: jump',
      'Left trigger / B: use equipment   •   Grip: slide',
      'X: retry   •   Y or headset menu: leave VR', text]
    rows.forEach((row,i)=>ctx.fillText(row,30,124+i*59,708))
    image.update()
  }
  hint('Follow the gold rings to equipment.')
  return {panel,hint,appearance(large:boolean,contrast:boolean){largerText=large;highContrast=contrast;const text=shown;shown=undefined;if(text)hint(text,named)},dispose:()=>{panel.dispose();material.dispose();image.dispose()}}
}
