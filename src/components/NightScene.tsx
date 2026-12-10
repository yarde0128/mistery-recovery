import { useEffect, useRef } from 'react'

const WIDTH = 1160
const HEIGHT = 318
type Point = readonly [number, number]
type Stops = ReadonlyArray<readonly [number, string]>

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function lineGradient(ctx: CanvasRenderingContext2D, from: Point, to: Point, stops: Stops) {
  const gradient = ctx.createLinearGradient(...from, ...to)
  for (const [offset, color] of stops) gradient.addColorStop(offset, color)
  return gradient
}

function polygon(ctx: CanvasRenderingContext2D, points: Point[], fill: string | CanvasGradient, stroke?: string) {
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (const point of points.slice(1)) ctx.lineTo(...point)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}

function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number,
  fill: string | CanvasGradient, stroke?: string) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}

function haze(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, stretch: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(stretch, 1)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  ctx.fillStyle = gradient
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
  ctx.restore()
}

function silhouette(ctx: CanvasRenderingContext2D, x: number, base: number, height: number, fill: string) {
  const peak = base - height
  polygon(ctx, [[x - 2, base], [x - 1, peak], [x + 2, peak + 11], [x + 4, base]], fill)
  for (let branch = 1; branch < 8; branch++) {
    const y = peak + (branch * height) / 10
    const width = height * (0.048 + branch * 0.017)
    polygon(ctx, [
      [x, y - height * 0.1], [x - width, y + height * 0.13], [x - width * 0.3, y + height * 0.1],
      [x + width * 0.7, y + height * 0.14], [x + width * 0.33, y + height * 0.06],
    ], fill)
  }
}

function drawRoad(ctx: CanvasRenderingContext2D, stop: number, blackout: boolean) {
  const random = seededRandom(227 + stop * 17)
  ctx.fillStyle = lineGradient(ctx, [0, 0], [WIDTH, HEIGHT], [
    [0, '#121015'], [0.47, '#262526'], [0.73, blackout ? '#282628' : '#545052'], [1, '#181719'],
  ])
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  haze(ctx, 859, 123, 169, 1.46, stop === 6 ? '#b1b4a465' : '#aa948655')

  for (let i = 0; i < 54; i++) {
    const far = i < 33
    const x = 420 + random() * 790
    const base = (far ? 187 : 198) + random() * 28
    const height = 34 + random() * (far ? 72 : 140)
    silhouette(ctx, x, base, height, far ? '#28272b54' : '#19171a94')
  }

  for (let i = 0; i < 11; i++) {
    haze(ctx, 460 + random() * 700, 132 + random() * 74, 17 + random() * 32, 3.2, '#a2928a38')
  }

  polygon(ctx, [[0, 225], [485, 209], [691, 204], [765, 177], [889, 178], [1160, 206], [1160, 318], [0, 318]],
    lineGradient(ctx, [0, 175], [0, 318], [[0, '#242122'], [1, '#0d0c0f']]))
  polygon(ctx, [[759, 192], [869, 187], [1160, 306], [1160, 318], [448, 318]],
    lineGradient(ctx, [0, 192], [0, 318], [[0, '#70696a45'], [1, '#89807a11']]))

  for (let index = 0; index < 4; index++) {
    const upper = 204 + index * index * 9
    const x = 777 - index * index * 17
    polygon(ctx, [[x, upper], [x + 3, upper], [x - 7 - index * 5, upper + 7 + index * 3], [x - 10 - index * 5, upper + 7 + index * 3]],
      '#bbae8443')
  }

  const pole = [[1092, 53], [1098, 53], [1098, 226], [1093, 228]] as Point[]
  polygon(ctx, pole, '#191517', '#73676663')
  plate(ctx, 1076, 58, 38, 46, 2, '#292626', '#7c6e6966')
  plate(ctx, 1082, 64, 26, 19, 1, '#625552', '#8b7c7567')
  ctx.fillStyle = '#b1958357'
  ctx.fillRect(1085, 89, 19, 3)
  ctx.fillRect(1088, 96, 13, 2)

  for (let i = 0; i < 1300; i++) {
    const x = random() * WIDTH
    const y = 197 + random() * 121
    ctx.fillStyle = i % 4 ? '#a6928c17' : '#b1966944'
    ctx.fillRect(x, y, 1 + random() * 3, 0.5)
  }
}

function drawBus(ctx: CanvasRenderingContext2D, blackout: boolean) {
  const body = lineGradient(ctx, [730, 63], [1021, 258], [
    [0, '#88746f'], [0.24, '#54494a'], [0.62, '#322b2e'], [1, '#191519'],
  ])
  const glass = lineGradient(ctx, [0, 118], [0, 204], [[0, '#15171b'], [0.55, '#28282a'], [1, '#141416']])

  haze(ctx, 862, 269, 38, 4.0, '#020203f0')
  if (!blackout) {
    haze(ctx, 801, 281, 19, 4.6, '#e3a57751')
    haze(ctx, 949, 286, 16, 3.7, '#d292715e')
    haze(ctx, 881, 310, 12, 5, '#c5633c33')
  }

  plate(ctx, 752, 229, 30, 49, 12, '#0d0d10', '#393234')
  plate(ctx, 894, 226, 28, 52, 12, '#0c0c0e', '#393234')
  plate(ctx, 976, 223, 25, 45, 12, '#100f10', '#463c3c')
  plate(ctx, 1021, 210, 24, 44, 12, '#0d0d0f', '#423739')

  polygon(ctx, [[916, 69], [1005, 93], [1041, 114], [1048, 153], [1048, 231], [941, 261], [916, 246]],
    lineGradient(ctx, [928, 89], [1053, 239], [[0, '#55494a'], [0.63, '#2c2629'], [1, '#262327']]), '#806a65')

  polygon(ctx, [[945, 116], [1028, 134], [1037, 155], [1037, 197], [949, 210]], '#100f12', '#6e5e5e')
  polygon(ctx, [[953, 120], [979, 127], [980, 203], [954, 206]], glass, '#6c5c5c')
  polygon(ctx, [[985, 129], [1009, 134], [1010, 184], [986, 187]], glass, '#6c5c5c')
  polygon(ctx, [[1014, 135], [1026, 138], [1034, 153], [1034, 180], [1015, 183]], glass, '#6c5c5c')
  polygon(ctx, [[945, 215], [1048, 196], [1048, 204], [945, 226]], '#815c514f')

  polygon(ctx, [[754, 70], [907, 69], [926, 79], [944, 108], [948, 185], [944, 249],
    [935, 262], [742, 262], [729, 248], [727, 184], [731, 101], [743, 80]], body, '#9d8580')
  polygon(ctx, [[735, 102], [753, 75], [906, 75], [936, 99], [940, 114], [734, 114]], '#46393b', '#9e8380')
  plate(ctx, 769, 86, 131, 25, 4, '#1c1215', '#866361')

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '700 17px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif'
  ctx.fillStyle = blackout ? '#654342' : '#ff7c67'
  ctx.shadowColor = '#ff3a23'
  ctx.shadowBlur = blackout ? 0 : 11
  ctx.fillText('末   班', 834.5, 97)
  ctx.restore()
  for (let y = 89; y < 108; y += 2) {
    ctx.fillStyle = '#160a0a57'
    ctx.fillRect(772, y, 125, 1)
  }

  plate(ctx, 739, 121, 193, 77, 7, '#1a1619', '#9c817c')
  plate(ctx, 743, 125, 90, 69, 5, glass, '#594e50')
  plate(ctx, 838, 125, 90, 69, 5, glass, '#594e50')
  polygon(ctx, [[747, 131], [827, 131], [827, 147], [748, 171]], '#726e731e')
  polygon(ctx, [[842, 130], [923, 130], [923, 141], [842, 163]], '#82797720')
  polygon(ctx, [[746, 191], [757, 179], [780, 177], [789, 190]], '#141317')
  polygon(ctx, [[892, 192], [888, 175], [894, 162], [906, 160], [914, 173], [921, 192]], '#131216')
  polygon(ctx, [[781, 187], [811, 164], [810, 167], [782, 190]], '#aca19b5a')
  polygon(ctx, [[878, 190], [903, 164], [904, 165], [880, 192]], '#9483884f')

  polygon(ctx, [[730, 205], [942, 205], [944, 212], [730, 213]], '#8f605659')
  plate(ctx, 790, 215, 94, 21, 2, '#1c191b', '#493c3b')
  ctx.fillStyle = '#82726b5c'
  for (let y = 218; y < 233; y += 4) ctx.fillRect(797, y, 80, 1)

  for (const x of [747, 896]) {
    plate(ctx, x, 215, 36, 20, 4, '#282224', '#887570')
    plate(ctx, x + 3, 218, 24, 12, 3, blackout ? '#5d4d47' : '#f7d4a4')
    plate(ctx, x + 29, 218, 4, 12, 1, blackout ? '#573c3c' : '#d97b58')
    if (!blackout) haze(ctx, x + 14, 224, 30, 1.45, '#ffd7a65c')
  }

  plate(ctx, 731, 243, 211, 13, 3, '#1b191c', '#544848')
  plate(ctx, 812, 240, 49, 11, 1, '#414750', '#7b7770')
  ctx.fillStyle = '#ac9f8e68'
  for (let x = 817; x < 853; x += 6) ctx.fillRect(x, 244, 4, 3)
  polygon(ctx, [[731, 140], [712, 143], [707, 153], [712, 162], [723, 162], [724, 149], [732, 146]], '#1b181b', '#766667')
  polygon(ctx, [[944, 132], [957, 132], [963, 138], [963, 155], [957, 157], [952, 143], [944, 142]], '#231e20', '#7f6966')

  const random = seededRandom(41)
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dcc3a330' : '#09090c60'
    const x = 738 + random() * 194
    const y = i < 85 ? 199 + random() * 56 : 74 + random() * 8
    ctx.fillRect(x, y, 0.6 + random() * 4, 0.5 + random() * 0.5)
  }
}

function paintScene(ctx: CanvasRenderingContext2D, stop: number, blackout: boolean) {
  drawRoad(ctx, stop, blackout)
  drawBus(ctx, blackout)

  haze(ctx, 679, 235, 58, 2.4, '#a59a8b26')
  haze(ctx, 1100, 241, 42, 2.4, '#977e792b')
  haze(ctx, 878, 297, 37, 3.9, blackout ? '#ad8a7b16' : '#a17a6a46')

  const pixels = ctx.getImageData(0, 0, WIDTH, HEIGHT)
  const random = seededRandom(326)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (random() - 0.5) * 16
    pixels.data[i] += noise
    pixels.data[i + 1] += noise
    pixels.data[i + 2] += noise
  }
  ctx.putImageData(pixels, 0, 0)
}

export function NightScene({ stop, blackout }: { stop: number; blackout: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) paintScene(ctx, stop, blackout)
  }, [stop, blackout])
  return <canvas ref={canvas} className="station-art" width={WIDTH} height={HEIGHT} aria-hidden="true" />
}
