import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Hands } from '@mediapipe/hands'
import { Camera } from '@mediapipe/camera_utils'

const CONFIG = {
  goldCount: 2000,
  redCount: 300,
  giftCount: 150,
  explodeRadius: 65,
  photoOrbitRadius: 25,
  treeHeight: 70,
  treeBaseRadius: 35
}

function createCustomTexture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  const cx = 64, cy = 64

  if (type === 'gold_glow') {
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, 40)
    grd.addColorStop(0, '#FFFFFF')
    grd.addColorStop(0.2, '#FFFFE0')
    grd.addColorStop(0.5, '#FFD700')
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grd
    ctx.fillRect(0, 0, 128, 128)
  } else if (type === 'red_light') {
    const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, 50)
    grd.addColorStop(0, '#FFAAAA')
    grd.addColorStop(0.3, '#FF0000')
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grd
    ctx.fillRect(0, 0, 128, 128)
  } else if (type === 'gift_red') {
    ctx.fillStyle = '#D32F2F'
    ctx.fillRect(20, 20, 88, 88)
    ctx.fillStyle = '#FFD700'
    ctx.fillRect(54, 20, 20, 88)
    ctx.fillRect(20, 54, 88, 20)
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'
    ctx.lineWidth = 2
    ctx.strokeRect(20, 20, 88, 88)
  }
  return new THREE.CanvasTexture(canvas)
}

// Detect mobile device
function isMobile() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth < 768
}

function App() {
  const containerRef = useRef(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [started, setStarted] = useState(false)
  const [currentState, setCurrentState] = useState('TREE')

  const sceneRef = useRef(null)
  const cameraRef = useRef(null)
  const rendererRef = useRef(null)
  const stateRef = useRef('TREE')
  const handXRef = useRef(0.5)
  const selectedIndexRef = useRef(0)
  const groupsRef = useRef({ gold: null, red: null, gift: null })
  const photoMeshesRef = useRef([])
  const decorationsRef = useRef({ title: null, star: null, love: null })

  useEffect(() => {
    if (!started) return

    // Detect mobile early
    const isMobileNow = isMobile()

    const textures = {
      gold: createCustomTexture('gold_glow'),
      red: createCustomTexture('red_light'),
      gift: createCustomTexture('gift_red')
    }

    const loader = new THREE.TextureLoader()
    const photoTextures = ['/image1.jpeg', '/image2.jpeg', '/image3.jpeg', '/image4.jpeg', '/image5.jpeg'].map(f => loader.load(f))

    // Audio
    const bgMusic = new Audio('/audio.mp3')
    bgMusic.loop = true
    bgMusic.volume = 1.0
    bgMusic.play().catch(e => console.log(e))

    // Scene setup
    const container = containerRef.current
    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x000000, 0.002)
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000)
    camera.position.z = 100
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    container.appendChild(renderer.domElement)
    rendererRef.current = renderer

    function createParticleSystem(type, count, size) {
      const pPositions = []
      const pExplodeTargets = []
      const pTreeTargets = []
      const pHeartTargets = []
      const sizes = []
      const phases = []

      for (let i = 0; i < count; i++) {
        // TREE
        const h = Math.random() * CONFIG.treeHeight
        const y = h - CONFIG.treeHeight / 2
        let radiusRatio = (type === 'gold') ? Math.sqrt(Math.random()) : 0.9 + Math.random() * 0.1
        const maxR = (1 - (h / CONFIG.treeHeight)) * CONFIG.treeBaseRadius
        const r = maxR * radiusRatio
        const theta = Math.random() * Math.PI * 2
        pTreeTargets.push(r * Math.cos(theta), y, r * Math.sin(theta))

        // EXPLODE
        const u = Math.random()
        const v = Math.random()
        const phi = Math.acos(2 * v - 1)
        const lam = 2 * Math.PI * u
        let radMult = (type === 'gift') ? 1.2 : 1.0
        const rad = CONFIG.explodeRadius * Math.cbrt(Math.random()) * radMult
        pExplodeTargets.push(rad * Math.sin(phi) * Math.cos(lam), rad * Math.sin(phi) * Math.sin(lam), rad * Math.cos(phi))

        // HEART
        const tHeart = Math.random() * Math.PI * 2
        let hx = 16 * Math.pow(Math.sin(tHeart), 3)
        let hy = 13 * Math.cos(tHeart) - 5 * Math.cos(2 * tHeart) - 2 * Math.cos(3 * tHeart) - Math.cos(4 * tHeart)
        const rFill = Math.pow(Math.random(), 0.3)
        hx *= rFill
        hy *= rFill
        let hz = (Math.random() - 0.5) * 8 * rFill
        const noise = 1.0
        hx += (Math.random() - 0.5) * noise
        hy += (Math.random() - 0.5) * noise
        hz += (Math.random() - 0.5) * noise
        const scaleH = 2.2
        pHeartTargets.push(hx * scaleH, hy * scaleH + 5, hz)

        pPositions.push(pTreeTargets[i * 3], pTreeTargets[i * 3 + 1], pTreeTargets[i * 3 + 2])
        sizes.push(size)
        phases.push(Math.random() * Math.PI * 2)
      }

      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pPositions, 3))
      geo.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1))

      const colors = new Float32Array(count * 3)
      const baseColor = new THREE.Color()
      if (type === 'gold') baseColor.setHex(0xFFD700)
      else if (type === 'red') baseColor.setHex(0xFF0000)
      else baseColor.setHex(0xFFFFFF)

      for (let i = 0; i < count; i++) {
        colors[i * 3] = baseColor.r
        colors[i * 3 + 1] = baseColor.g
        colors[i * 3 + 2] = baseColor.b
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

      geo.userData = {
        tree: pTreeTargets, explode: pExplodeTargets, heart: pHeartTargets,
        phases: phases, baseColor: baseColor, baseSize: size
      }

      const mat = new THREE.PointsMaterial({
        size: size,
        map: textures[type],
        transparent: true, opacity: 1.0,
        vertexColors: true,
        blending: (type === 'gift') ? THREE.NormalBlending : THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true
      })

      const points = new THREE.Points(geo, mat)
      scene.add(points)
      return points
    }

    groupsRef.current.gold = createParticleSystem('gold', CONFIG.goldCount, 2.0)
    groupsRef.current.red = createParticleSystem('red', CONFIG.redCount, 3.5)
    groupsRef.current.gift = createParticleSystem('gift', CONFIG.giftCount, 3.0)

    // Photos
    const geo = new THREE.PlaneGeometry(8, 8)
    const borderGeo = new THREE.PlaneGeometry(9, 9)
    const borderMat = new THREE.MeshBasicMaterial({ color: 0xFFD700 })

    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: photoTextures[i], side: THREE.DoubleSide })
      const mesh = new THREE.Mesh(geo, mat)
      const border = new THREE.Mesh(borderGeo, borderMat)
      border.position.z = -0.1
      mesh.add(border)
      mesh.visible = false
      mesh.scale.set(0, 0, 0)
      scene.add(mesh)
      photoMeshesRef.current.push(mesh)
    }

    // Decorations
    // Title - VIETNAMESE
    const titleCanvas = document.createElement('canvas')
    titleCanvas.width = 1024
    titleCanvas.height = 256
    const titleCtx = titleCanvas.getContext('2d')
    titleCtx.font = 'bold italic 70px "Times New Roman"'
    titleCtx.fillStyle = '#FFD700'
    titleCtx.textAlign = 'center'
    titleCtx.shadowColor = '#FF0000'
    titleCtx.shadowBlur = 40
    titleCtx.fillText('CHÚC MỪNG GIÁNG SINH', 512, 130)
    const titleTex = new THREE.CanvasTexture(titleCanvas)
    const titleMat = new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, blending: THREE.AdditiveBlending })
    const titleMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 15), titleMat)
    titleMesh.position.set(0, 50, 0)
    scene.add(titleMesh)
    decorationsRef.current.title = titleMesh

    // Star
    const starCanvas = document.createElement('canvas')
    starCanvas.width = 128
    starCanvas.height = 128
    const sCtx = starCanvas.getContext('2d')
    sCtx.fillStyle = '#FFFF00'
    sCtx.shadowColor = '#FFF'
    sCtx.shadowBlur = 20
    sCtx.beginPath()
    const cx = 64, cy = 64, outer = 50, inner = 20
    for (let i = 0; i < 5; i++) {
      sCtx.lineTo(cx + Math.cos((18 + i * 72) / 180 * Math.PI) * outer, cy - Math.sin((18 + i * 72) / 180 * Math.PI) * outer)
      sCtx.lineTo(cx + Math.cos((54 + i * 72) / 180 * Math.PI) * inner, cy - Math.sin((54 + i * 72) / 180 * Math.PI) * inner)
    }
    sCtx.closePath()
    sCtx.fill()
    const starTex = new THREE.CanvasTexture(starCanvas)
    const starMat = new THREE.MeshBasicMaterial({ map: starTex, transparent: true, blending: THREE.AdditiveBlending })
    const starMesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), starMat)
    starMesh.position.set(0, CONFIG.treeHeight / 2 + 2, 0)
    scene.add(starMesh)
    decorationsRef.current.star = starMesh

    // Love text - VIETNAMESE
    const loveCanvas = document.createElement('canvas')
    loveCanvas.width = 1024
    loveCanvas.height = 256
    const lCtx = loveCanvas.getContext('2d')
    lCtx.font = 'bold 100px "Segoe UI", sans-serif'
    lCtx.fillStyle = '#FF69B4'
    lCtx.textAlign = 'center'
    lCtx.shadowColor = '#FF1493'
    lCtx.shadowBlur = 40
    lCtx.fillText('Yêu Em ❤️', 512, 130)
    const loveTex = new THREE.CanvasTexture(loveCanvas)
    const loveMat = new THREE.MeshBasicMaterial({ map: loveTex, transparent: true, blending: THREE.AdditiveBlending })
    // Smaller size on mobile
    const loveSize = isMobileNow ? { width: 45, height: 12 } : { width: 70, height: 18 }
    const loveMesh = new THREE.Mesh(new THREE.PlaneGeometry(loveSize.width, loveSize.height), loveMat)
    loveMesh.position.set(0, 0, 20)
    loveMesh.visible = false
    scene.add(loveMesh)
    decorationsRef.current.love = loveMesh

    function updateParticleGroup(group, type, targetState, speed, handRotY, time) {
      const positions = group.geometry.attributes.position.array
      const sizes = group.geometry.attributes.size.array
      const colors = group.geometry.attributes.color.array
      const phases = group.geometry.userData.phases
      const baseColor = group.geometry.userData.baseColor
      const baseSize = group.geometry.userData.baseSize

      const targetKey = (targetState === 'TREE') ? 'tree' : (targetState === 'HEART' ? 'heart' : 'explode')
      const targets = group.geometry.userData[(targetState === 'PHOTO') ? 'explode' : targetKey]

      for (let i = 0; i < positions.length; i++) {
        positions[i] += (targets[i] - positions[i]) * speed
      }
      group.geometry.attributes.position.needsUpdate = true

      const count = positions.length / 3

      if (targetState === 'TREE') {
        group.rotation.y += 0.003
        for (let i = 0; i < count; i++) {
          sizes[i] = baseSize
          let brightness = 1.0
          if (type === 'red') {
            brightness = 0.5 + 0.5 * Math.sin(time * 3 + phases[i])
          } else if (type === 'gold') {
            brightness = 0.8 + 0.4 * Math.sin(time * 10 + phases[i])
          }
          colors[i * 3] = baseColor.r * brightness
          colors[i * 3 + 1] = baseColor.g * brightness
          colors[i * 3 + 2] = baseColor.b * brightness
        }
        group.geometry.attributes.color.needsUpdate = true
        group.geometry.attributes.size.needsUpdate = true
      } else if (targetState === 'HEART') {
        group.rotation.y = 0
        const beatScale = 1 + Math.abs(Math.sin(time * 3)) * 0.15
        group.scale.set(beatScale, beatScale, beatScale)
        for (let i = 0; i < count; i++) {
          colors[i * 3] = baseColor.r
          colors[i * 3 + 1] = baseColor.g
          colors[i * 3 + 2] = baseColor.b
          if (i % 3 === 0) sizes[i] = baseSize
          else sizes[i] = 0
        }
        group.geometry.attributes.color.needsUpdate = true
        group.geometry.attributes.size.needsUpdate = true
      } else {
        group.scale.set(1, 1, 1)
        group.rotation.y += (handRotY - group.rotation.y) * 0.1
        for (let i = 0; i < count; i++) {
          sizes[i] = baseSize
          let brightness = 1.0
          if (type === 'gold' || type === 'red') {
            brightness = 0.8 + 0.5 * Math.sin(time * 12 + phases[i])
          }
          colors[i * 3] = baseColor.r * brightness
          colors[i * 3 + 1] = baseColor.g * brightness
          colors[i * 3 + 2] = baseColor.b * brightness
        }
        group.geometry.attributes.size.needsUpdate = true
        group.geometry.attributes.color.needsUpdate = true
      }
    }

    function animate() {
      requestAnimationFrame(animate)
      const time = Date.now() * 0.001
      const speed = 0.08
      const handRotY = (handXRef.current - 0.5) * 4.0
      const state = stateRef.current
      const photoMeshes = photoMeshesRef.current
      const { title: titleMesh, star: starMesh, love: loveMesh } = decorationsRef.current

      updateParticleGroup(groupsRef.current.gold, 'gold', state, speed, handRotY, time)
      updateParticleGroup(groupsRef.current.red, 'red', state, speed, handRotY, time)
      updateParticleGroup(groupsRef.current.gift, 'gift', state, speed, handRotY, time)

      if (state === 'TREE') {
        titleMesh.visible = true
        starMesh.visible = true
        loveMesh.visible = false
        titleMesh.scale.lerp(new THREE.Vector3(1, 1, 1), 0.1)
        starMesh.rotation.z -= 0.02
        starMesh.material.opacity = 0.7 + 0.3 * Math.sin(time * 5)
        photoMeshes.forEach(m => {
          m.scale.lerp(new THREE.Vector3(0, 0, 0), 0.1)
          m.visible = false
        })
      } else if (state === 'HEART') {
        titleMesh.visible = false
        starMesh.visible = false
        loveMesh.visible = true
        photoMeshes.forEach(m => { m.visible = false })
        const s = 1 + Math.abs(Math.sin(time * 3)) * 0.1
        loveMesh.scale.set(s, s, 1)
      } else if (state === 'EXPLODE') {
        titleMesh.visible = false
        starMesh.visible = false
        loveMesh.visible = false
        const baseAngle = groupsRef.current.gold.rotation.y
        const angleStep = (Math.PI * 2) / 5
        let bestIdx = 0
        let maxZ = -999
        photoMeshes.forEach((mesh, i) => {
          mesh.visible = true
          const angle = baseAngle + i * angleStep
          const x = Math.sin(angle) * CONFIG.photoOrbitRadius
          const z = Math.cos(angle) * CONFIG.photoOrbitRadius
          const y = Math.sin(time + i) * 3
          mesh.position.lerp(new THREE.Vector3(x, y, z), 0.1)
          mesh.lookAt(camera.position)
          if (z > maxZ) {
            maxZ = z
            bestIdx = i
          }
          if (z > 5) {
            const ds = 1.0 + (z / CONFIG.photoOrbitRadius) * 0.8
            mesh.scale.lerp(new THREE.Vector3(ds, ds, ds), 0.1)
          } else {
            mesh.scale.lerp(new THREE.Vector3(0.6, 0.6, 0.6), 0.1)
          }
        })
        selectedIndexRef.current = bestIdx
      } else if (state === 'PHOTO') {
        loveMesh.visible = false
        photoMeshes.forEach((mesh, i) => {
          if (i === selectedIndexRef.current) {
            mesh.position.lerp(new THREE.Vector3(0, 0, 60), 0.1)
            mesh.scale.lerp(new THREE.Vector3(5, 5, 5), 0.1)
            mesh.lookAt(camera.position)
            mesh.rotation.z = 0
          } else {
            mesh.scale.lerp(new THREE.Vector3(0, 0, 0), 0.1)
          }
        })
      }

      renderer.render(scene, camera)
    }

    animate()

    // Hand tracking - works on both desktop and mobile
    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    const hands = new Hands({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    })

    // Use lighter model on mobile for better performance
    hands.setOptions({
      maxNumHands: 2,
      modelComplexity: isMobileNow ? 0 : 1, // Lighter model on mobile
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    })

    hands.onResults(results => {
      ctx.clearRect(0, 0, 100, 75)
      ctx.drawImage(results.image, 0, 0, 100, 75)

      if (results.multiHandLandmarks.length === 2) {
        const h1 = results.multiHandLandmarks[0]
        const h2 = results.multiHandLandmarks[1]
        const distIndex = Math.hypot(h1[8].x - h2[8].x, h1[8].y - h2[8].y)
        const distThumb = Math.hypot(h1[4].x - h2[4].x, h1[4].y - h2[4].y)
        if (distIndex < 0.15 && distThumb < 0.15) {
          stateRef.current = 'HEART'
          setCurrentState('HEART')
          return
        }
      }

      if (results.multiHandLandmarks.length > 0) {
        const lm = results.multiHandLandmarks[0]
        handXRef.current = lm[9].x
        const tips = [8, 12, 16, 20]
        const wrist = lm[0]
        let openDist = 0
        tips.forEach(i => openDist += Math.hypot(lm[i].x - wrist.x, lm[i].y - wrist.y))
        const avgDist = openDist / 4
        const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y)

        if (avgDist < 0.25) {
          stateRef.current = 'TREE'
          setCurrentState('TREE')
        } else if (pinchDist < 0.05) {
          stateRef.current = 'PHOTO'
          setCurrentState('PHOTO')
        } else {
          stateRef.current = 'EXPLODE'
          setCurrentState('EXPLODE')
        }
      } else {
        stateRef.current = 'TREE'
        setCurrentState('TREE')
      }
    })

    // Request camera with facingMode for mobile (use front camera)
    const cameraUtils = new Camera(video, {
      onFrame: async () => {
        await hands.send({ image: video })
      },
      width: isMobileNow ? 240 : 320, // Lower resolution on mobile
      height: isMobileNow ? 180 : 240,
      facingMode: 'user' // Front camera
    })
    cameraUtils.start()

    const handleResize = () => {
      if (camera) {
        camera.aspect = window.innerWidth / window.innerHeight
        camera.updateProjectionMatrix()
        renderer.setSize(window.innerWidth, window.innerHeight)
      }
    }
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
      bgMusic.pause()
      renderer.dispose()
      container.removeChild(renderer.domElement)
    }
  }, [started])

  return (
    <>
      <div id="canvas-container" ref={containerRef}></div>
      <video ref={videoRef} className="input_video" style={{ display: 'none' }}></video>
      <canvas id="camera-preview" ref={canvasRef}></canvas>

      {!started ? (
        <div id="ui-layer">
          <div className="guide">
            <b>Mở tay:</b> Bung nổ &nbsp;|&nbsp; <b>Trái tim:</b> Yêu thương &nbsp;|&nbsp; <b>Nắm tay:</b> Cây thông
          </div>
          <button className="start-button" onClick={() => setStarted(true)}>
            BẮT ĐẦU
          </button>
        </div>
      ) : (
        <>
          {/* Sticky guide - always visible */}
          <div className="sticky-guide">
            <div className="desktop-guide">
              <span className={currentState === 'EXPLODE' ? 'active' : ''}>🖐 <b>Mở tay:</b> Bung nổ</span>
              <span className={currentState === 'HEART' ? 'active' : ''}>🫶 <b>Trái tim:</b> Yêu thương</span>
              <span className={currentState === 'TREE' ? 'active' : ''}>✊ <b>Nắm tay:</b> Cây thông</span>
            </div>
          </div>
        </>
      )}

      <div id="copyright">© by vandiep</div>
    </>
  )
}

export default App
