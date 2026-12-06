import { PITCH } from './engine/config.js';
import { displayPlayerName } from '../../../player-design.mjs?v=174';
import { CENTRE, clamp, distance, keeper, mix, point } from './engine/geometry.js';

const WORLD = { width: 124, height: 81, x: 9.5, y: 6.5 };
const KEEPER_COLOURS = ['#53e4f5', '#ffc857'];
const MARKER_RIM = 0.28;

function markerOutline(colour) {
  if (!/^#[0-9a-f]{6}$/i.test(colour)) return '#080b09';
  const rgb = Number.parseInt(colour.slice(1), 16);
  const brightness = ((rgb >> 16) * .2126 + ((rgb >> 8) & 255) * .7152 + (rgb & 255) * .0722);
  return brightness < 77 ? '#adc4b7' : '#080b09';
}

// Allow close challenges in the simulation while keeping the drawn roles legible.
function markerLayout(positions, radius, focus) {
  const minGap = radius * 2 + MARKER_RIM + 0.14;
  const settleGap = minGap + 0.16;
  const layout = positions.map(({ x, y }) => point(x, y));
  const minX = -WORLD.x + radius + MARKER_RIM;
  const minY = -WORLD.y + radius + MARKER_RIM;
  const maxX = WORLD.width + minX - 2 * (radius + MARKER_RIM);
  const maxY = WORLD.height + minY - 2 * (radius + MARKER_RIM);

  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (let i = 0; i < layout.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        const a = layout[i];
        const b = layout[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const gapSquared = dx * dx + dy * dy;
        if (gapSquared >= settleGap ** 2) continue;
        const gap = Math.sqrt(gapSquared);
        if (gap < 1e-6) {
          dx = 1;
          dy = 0;
        } else {
          dx /= gap;
          dy /= gap;
        }
        const push = settleGap - gap;
        const moveA = i === focus ? 0 : j === focus ? push : push / 2;
        const moveB = push - moveA;
        a.x = clamp(a.x - dx * moveA, minX, maxX);
        a.y = clamp(a.y - dy * moveA, minY, maxY);
        b.x = clamp(b.x + dx * moveB, minX, maxX);
        b.y = clamp(b.y + dy * moveB, minY, maxY);
        moved = true;
      }
    }
    if (!moved) return layout;
  }

  // In a tight cluster, find the nearest clear drawing position for any marker
  // still touching one already placed. Use a shared, deterministic grid.
  const ids = layout.map((_, id) => id);
  if (ids.includes(focus)) ids.unshift(...ids.splice(focus, 1));
  const placed = [];
  const clear = (x, y) => placed.every(other => (x - other.x) ** 2 + (y - other.y) ** 2 >= minGap ** 2);
  for (const id of ids) {
    const marker = layout[id];
    if (!clear(marker.x, marker.y)) {
      let best = Infinity;
      let target = marker;
      for (let y = minY; y <= maxY; y += minGap) {
        for (let x = minX; x <= maxX; x += minGap) {
          const offset = (marker.x - x) ** 2 + (marker.y - y) ** 2;
          if (offset < best && clear(x, y)) {
            best = offset;
            target = point(x, y);
          }
        }
      }
      layout[id] = target;
    }
    placed.push(layout[id]);
  }
  return layout;
}

export function snapshot(match) {
  return {
    players: match.players.map(({ x, y }) => ({ x, y })),
    ball: { x: match.ball.x, y: match.ball.y, height: match.ball.height, state: match.ball.state },
  };
}

export function celebrationScene(match, before, event) {
  const { direction, players } = match.teams[event.team];
  const ball = {
    x: direction === 1 ? PITCH.length + 0.65 : -0.65,
    y: clamp(before.ball.y, CENTRE.y - PITCH.goal / 2 + 0.7, CENTRE.y + PITCH.goal / 2 - 0.7),
    height: 0, state: 'dead',
  };
  const outfield = players.slice(1);
  const scorer = event.player ?? outfield.reduce((closest, player) =>
    distance(before.players[player.id], ball) < distance(before.players[closest.id], ball) ? player : closest).id;
  const start = before.players[scorer];
  const flank = start.y < CENTRE.y ? -1 : 1;
  const destination = point(clamp(start.x + direction * 5, 3, PITCH.length - 3),
    clamp(start.y + flank * 9, 3, PITCH.width - 3));
  const followers = outfield.filter(player => player.id !== scorer && distance(before.players[player.id], start) < 16)
    .sort((a, b) => distance(before.players[a.id], start) - distance(before.players[b.id], start)).slice(0, 2);
  const targets = new Map([[scorer, destination]]);
  followers.forEach((player, index) => {
    targets.set(player.id, point(clamp(destination.x - direction * (index + 1) * 2.6, 3, PITCH.length - 3),
      clamp(destination.y - flank * (index + 1) * 2.2, 3, PITCH.width - 3)));
  });
  return { players: before.players, ball, scorer, targets };
}

export function celebrationSnapshot(scene, progress) {
  const eased = progress * progress * (3 - 2 * progress);
  const players = scene.players.map((start, id) => {
    const target = scene.targets.get(id);
    return target ? point(mix(start.x, target.x, eased), mix(start.y, target.y, eased)) : start;
  });
  return { players, ball: scene.ball, scorer: scene.scorer };
}

function interpolated(previous, current, amount) {
  if (!previous || Math.hypot(previous.x - current.x, previous.y - current.y) > 12) return current;
  return { x: mix(previous.x, current.x, amount), y: mix(previous.y, current.y, amount) };
}

function pitchBackground(ctx) {
  const { length, width, goal, boxDepth, boxHalfWidth, centreCircle } = PITCH;
  ctx.fillStyle = '#0c3324';
  ctx.fillRect(-WORLD.x, -WORLD.y, WORLD.width, WORLD.height);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#155437' : '#185e3e';
    ctx.fillRect(i * length / 14, 0, length / 14 + 0.04, width);
  }
  ctx.strokeStyle = '#e3f2ddc9';
  ctx.lineWidth = 0.17;
  ctx.strokeRect(0, 0, length, width);
  ctx.beginPath();
  ctx.moveTo(CENTRE.x, 0);
  ctx.lineTo(CENTRE.x, width);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, centreCircle, 0, Math.PI * 2);
  ctx.stroke();

  for (const { x, direction } of [{ x: 0, direction: 1 }, { x: length, direction: -1 }]) {
    const rect = (depth, halfWidth) => ctx.strokeRect(direction === 1 ? x : x - depth, CENTRE.y - halfWidth, depth, halfWidth * 2);
    rect(boxDepth, boxHalfWidth);
    rect(5.5, 9.16);
    const spot = x + direction * PITCH.spot;
    const theta = Math.acos((boxDepth - PITCH.spot) / centreCircle);
    ctx.beginPath();
    ctx.arc(spot, CENTRE.y, centreCircle, direction === 1 ? -theta : Math.PI - theta, direction === 1 ? theta : Math.PI + theta);
    ctx.stroke();
    ctx.fillStyle = '#e3f2dd';
    ctx.beginPath();
    ctx.arc(spot, CENTRE.y, 0.24, 0, Math.PI * 2);
    ctx.fill();
    // Draw a more visible goal frame. The match still uses the regulation opening.
    const netDepth = 3.5;
    const netWidth = goal * 1.18;
    const goalBack = direction === 1 ? x - netDepth : x;
    const top = CENTRE.y - netWidth / 2;
    ctx.save();
    ctx.fillStyle = '#b8ded94a';
    ctx.strokeStyle = '#f0fbec';
    ctx.lineWidth = 0.25;
    ctx.fillRect(goalBack, top, netDepth, netWidth);
    ctx.strokeRect(goalBack, top, netDepth, netWidth);
    ctx.strokeStyle = '#edf8df88';
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    for (let dy = 0.7; dy < netWidth; dy += 0.7) {
      ctx.moveTo(goalBack, top + dy);
      ctx.lineTo(goalBack + netDepth, top + dy);
    }
    for (let dx = 0.7; dx < netDepth; dx += 0.7) {
      ctx.moveTo(goalBack + dx, top);
      ctx.lineTo(goalBack + dx, top + netWidth);
    }
    ctx.stroke();
    ctx.restore();
    for (const y of [0, width]) {
      const start = x === 0 ? (y === 0 ? 0 : -Math.PI / 2) : (y === 0 ? Math.PI / 2 : Math.PI);
      ctx.beginPath();
      ctx.arc(x, y, 1, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#e3f2dd';
  ctx.beginPath();
  ctx.arc(CENTRE.x, CENTRE.y, 0.24, 0, Math.PI * 2);
  ctx.fill();
}

function drawCarrierName(ctx, name, player, radius, canvasWidth) {
  const unit = WORLD.width / canvasWidth;
  const textSize = (canvasWidth < 460 ? 10 : 12) * unit;
  ctx.font = '700 ' + textSize + 'px Utendo';
  const width = ctx.measureText(name).width + 10 * unit;
  const height = textSize + 5 * unit;
  const gap = 3 * unit;
  const left = clamp(player.x - width / 2, -WORLD.x + gap, WORLD.width - WORLD.x - width - gap);
  const above = player.y - radius - gap - height;
  const top = above >= -WORLD.y + gap ? above : player.y + radius + gap;
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, 4 * unit);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(name, left + width / 2, top + height / 2);
}

function fitText(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(cut + '…').width > max) cut = cut.slice(0, -1);
  return cut.trimEnd() + '…';
}

export function playerTagOpacity(tag,now=performance.now()){
 if(!Number.isFinite(tag?.expiresAt))return 1;
 return Math.min(1,Math.max(0,(tag.expiresAt-now)/350));
}
// Identical black and white player name tags on both sides. Team colours belong on markers only.
function drawPlayerTag(ctx, tag, player, radius, canvasWidth) {
  const unit = WORLD.width / canvasWidth;
  const opacity=playerTagOpacity(tag);
  if(opacity<=0)return;
  ctx.save();
  ctx.globalAlpha*=opacity;
  ctx.lineWidth = (tag.compact?1.5:2.2) * unit;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(player.x, player.y, radius + (tag.compact?1.6:2.6) * unit, 0, Math.PI * 2);
  ctx.stroke();
  const nameSize = (tag.compact?11:14) * unit;
  const teamSize = tag.compact?0:12 * unit;
  const padX = (tag.compact?5:9) * unit;
  const padY = (tag.compact?3:6) * unit;
  const lineGap = tag.compact?0:2 * unit;
  const gap = 4 * unit;
  const maxText = WORLD.width - 2 * gap - 2 * padX;
  ctx.font = '700 ' + nameSize + 'px Utendo';
  const name = fitText(ctx, displayPlayerName(tag.name), maxText);
  const nameWidth = ctx.measureText(name).width;
  if(teamSize)ctx.font = '700 ' + teamSize + 'px Utendo';
  const team=teamSize?fitText(ctx,String(tag.team??''),maxText):'';
  const teamWidth=teamSize?ctx.measureText(team).width:0;
  const width = Math.max(nameWidth, teamWidth) + 2 * padX;
  const height = nameSize + teamSize + lineGap + 2 * padY;
  const left = clamp(player.x - width / 2, -WORLD.x + gap, WORLD.width - WORLD.x - width - gap);
  // Keep clear of the overlay controls along the top edge of the pitch.
  const above = player.y - radius - 4 * unit - height;
  const top = clamp(above >= -WORLD.y + 46 * unit ? above : player.y + radius + 4 * unit,-WORLD.y+gap,WORLD.height-WORLD.y-height-gap);
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, (tag.compact?4:6) * unit);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + nameSize + 'px Utendo';
  ctx.fillText(name, left + width / 2, top + padY + nameSize / 2);
  if(teamSize){ctx.font = '700 ' + teamSize + 'px Utendo';
  ctx.fillText(team, left + width / 2, top + padY + nameSize + lineGap + teamSize / 2);}
  ctx.restore();
}

export class Pitch {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.visible = [];
    this.markerSize = 50;
    this.showLabels = true;
    this.highlight = null;
  }

  draw(match, previous, alpha, selected = null, presentation = null) {
    const { canvas, ctx } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    // One scale on both axes so the pitch is never stretched. Any spare
    // space around the 124:81 world is filled with the surround colour.
    const scale = Math.min(canvas.width / WORLD.width, canvas.height / WORLD.height);
    const offsetX = (canvas.width - WORLD.width * scale) / 2;
    const offsetY = (canvas.height - WORLD.height * scale) / 2;
    this.view = { scale: scale / dpr, x: offsetX / dpr, y: offsetY / dpr };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // The grass and lines never change, so draw them once per size and reuse.
    const key = canvas.width + 'x' + canvas.height;
    if (this.backgroundKey !== key) {
      const layer = this.background ?? document.createElement('canvas');
      layer.width = canvas.width;
      layer.height = canvas.height;
      const paint = layer.getContext('2d');
      paint.fillStyle = '#0c3324';
      paint.fillRect(0, 0, layer.width, layer.height);
      paint.setTransform(scale, 0, 0, scale, offsetX + WORLD.x * scale, offsetY + WORLD.y * scale);
      pitchBackground(paint);
      this.background = layer;
      this.backgroundKey = key;
    }
    ctx.drawImage(this.background, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, offsetX + WORLD.x * scale, offsetY + WORLD.y * scale);
    const compact = WORLD.width * this.view.scale < 460;
    const size = this.markerSize;
    const markerScale = size <= 50 ? mix(0.65, 1, size / 50) : mix(1, 1.45, (size - 50) / 50);
    const radius = (compact ? 1.92 : 1.72) * markerScale;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const focus = presentation?.scorer ?? match.ball.owner ?? match.restart?.taker;
    this.hitRadius = radius;
    const positions = markerLayout(match.players.map(player =>
      presentation?.players[player.id] ?? interpolated(previous?.players[player.id], player, alpha)), radius, focus);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (const player of match.players) {
      const { x, y } = positions[player.id];
      ctx.beginPath();
      ctx.ellipse(x + radius * 0.22, y + radius * 0.62, radius * 0.92, radius * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const outlines = match.teams.map(team => markerOutline(team.club.colour));
    for (const player of match.players) {
      const { x, y } = positions[player.id];
      const { colour, ink } = match.teams[player.team].club;
      const isKeeper = keeper(player);
      ctx.beginPath();
      if (isKeeper) {
        ctx.moveTo(x - radius * 0.866, y - radius * 0.5);
        ctx.lineTo(x + radius * 0.866, y - radius * 0.5);
        ctx.lineTo(x, y + radius);
        ctx.closePath();
      } else {
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = isKeeper && !match.uniformColours ? KEEPER_COLOURS[player.team] : colour;
      ctx.fill();
      ctx.strokeStyle = isKeeper && !match.uniformColours ? '#080b09' : outlines[player.team];
      ctx.lineWidth = MARKER_RIM;
      ctx.lineJoin = 'round';
      ctx.stroke();
      if (this.showLabels) {
        const labelSize = (isKeeper ? 0.98 : compact ? 1.48 : 1.35) * markerScale;
        ctx.font = '700 ' + labelSize + 'px Utendo';
        ctx.fillStyle = isKeeper && !match.uniformColours ? '#080b09' : ink;
        ctx.fillText(player.role, x, isKeeper ? y - radius * 0.11 : y + 0.06, radius * (isKeeper ? 1.12 : 1.76));
      }
    }
    this.visible = positions;
    const liveBall = presentation?.ball ?? match.ball;
    const prior = !presentation && previous?.ball?.state === liveBall.state ? previous.ball : null;
    const ball = interpolated(prior, liveBall, alpha);
    const altitude = prior ? mix(prior.height, liveBall.height, alpha) : liveBall.height;
    let x = ball.x;
    let y = ball.y;
    if (liveBall.state === 'controlled') {
      const player = match.players[liveBall.owner];
      const heading = player.vx || player.vy ? Math.atan2(player.vy, player.vx) : 0.7;
      const rendered = positions[player.id];
      x = rendered.x + Math.cos(heading) * (radius + 0.54);
      y = rendered.y + Math.sin(heading) * (radius + 0.54);
    }
    if (!presentation && liveBall.state === 'dead' && match.restart?.type === 'kickoff') {
      const taker = positions[match.restart.taker];
      if (distance(taker, ball) < radius) y = taker.y + radius + 0.54;
    }
    ctx.fillStyle = '#101d1b66';
    ctx.beginPath();
    ctx.ellipse(x + 0.2, y + 0.44, 0.50, 0.37, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - altitude * 0.48, 0.57 + altitude * 0.035, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf0';
    ctx.strokeStyle = '#1b2724';
    ctx.lineWidth = 0.16;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 0.17, y - altitude * 0.48 - 0.17, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    const tag = this.highlight;
    if (this.showLabels && liveBall.state === 'controlled' && tag?.id !== liveBall.owner) {
      const carrier = match.players[liveBall.owner];
      drawCarrierName(ctx, displayPlayerName(carrier.source.name), positions[carrier.id], radius, WORLD.width * this.view.scale);
    }
    if (tag && positions[tag.id]) drawPlayerTag(ctx, tag, positions[tag.id], radius, WORLD.width * this.view.scale);
  }

  playerAt(event, reachPx = 0) {
    // offsetX/Y are in the canvas's own coordinates, so this stays right even
    // when the full view is turned sideways with a CSS transform.
    const view = this.view ?? { scale: this.canvas.clientWidth / WORLD.width, x: 0, y: 0 };
    const x = (event.offsetX - view.x) / view.scale - WORLD.x;
    const y = (event.offsetY - view.y) / view.scale - WORLD.y;
    let nearest = null;
    let gap = Math.max(2.2, (this.hitRadius ?? 1.72) + 0.45, reachPx / view.scale);
    for (const [id, position] of this.visible.entries()) {
      const metres = Math.hypot(x - position.x, y - position.y);
      if (metres < gap) {
        gap = metres;
        nearest = id;
      }
    }
    return nearest;
  }
}
