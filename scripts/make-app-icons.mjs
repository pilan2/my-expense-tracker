// 앱 아이콘 원본(assets/app-icon-source.png)에서 각 크기 아이콘을 만든다. 아이콘을 바꿀 때만 직접 실행한다.
//   node scripts/make-app-icons.mjs
// 원본은 흰 여백 안에 둥근 분홍 사각형이 있는 그림이다. 휴대폰이 아이콘 모서리를 직접 둥글게 깎으므로
// 흰 여백이 테두리로 보이지 않도록 분홍 사각형만 잘라내고, 잘린 둥근 모서리의 흰 부분은 배경 분홍으로 채운다.
import sharp from "sharp";
import { writeFile } from "node:fs/promises";

const source = "assets/app-icon-source.png";
const { data, info } = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;
const at = (x, y) => (y * width + x) * 3;
const isWhite = (i) => data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245;

// 흰 여백이 아닌 영역(분홍 사각형)의 경계
let left = width, top = height, right = 0, bottom = 0;
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  if (isWhite(at(x, y))) continue;
  left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
}
const size = Math.min(right - left, bottom - top) + 1;
const crop = await sharp(source).removeAlpha().extract({ left, top, width: size, height: size }).raw().toBuffer();

// 배경 분홍은 왼쪽 가장자리 가운데에서 잰다.
const pinkAt = ((size >> 1) * size + 8) * 3;
const pink = [crop[pinkAt], crop[pinkAt + 1], crop[pinkAt + 2]];
// 배경을 단색 하나로 고른다: 원본 분홍에는 옅은 그라데이션과 가장자리 테두리가 있어, 모서리만 채우면
// 경계가 사각형으로 비친다. 모서리에서 출발해 배경에 이어진 픽셀(흰 여백·흐린 경계·분홍 배경)을 모두
// 같은 분홍으로 칠한다. 영수증·차트는 흰 테두리로 배경과 나뉘어 있어 여기서 멈춘다.
const distance = (i) => Math.hypot(crop[i] - pink[0], crop[i + 1] - pink[1], crop[i + 2] - pink[2]);
// 흰 여백과 흐린 테두리는 둥근 사각형 바깥이나 테두리 바로 안쪽에만 있다. 맨 윗줄에서 처음 분홍이
// 나오는 위치로 모서리 반지름을 재고, 그 둥근 사각형의 테두리에서 8px 안까지만 지나가게 해
// 가장자리 가까이 있는 흰 영수증은 칠하지 않는다.
let radius = 0;
while (radius < size / 2 && crop[radius * 3 + 1] > pink[1] + 8) radius++;
const edgeDistance = (x, y) => {
  const dx = Math.max(radius - x, 0, x - (size - 1 - radius)), dy = Math.max(radius - y, 0, y - (size - 1 - radius));
  if (dx > 0 && dy > 0) return radius - Math.hypot(dx, dy);
  return Math.min(x, y, size - 1 - x, size - 1 - y);
};
const outerMargin = (i, x, y) => edgeDistance(x, y) < 8;
const seen = new Uint8Array(size * size);
const stack = [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]];
while (stack.length) {
  const [x, y] = stack.pop();
  if (x < 0 || y < 0 || x >= size || y >= size) continue;
  const p = y * size + x;
  if (seen[p]) continue;
  const i = p * 3;
  if (distance(i) >= 22 && !outerMargin(i, x, y)) continue;
  seen[p] = 1;
  crop[i] = pink[0]; crop[i + 1] = pink[1]; crop[i + 2] = pink[2];
  stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
}
const full = () => sharp(crop, { raw: { width: size, height: size, channels: 3 } });

for (const px of [512, 192]) await full().resize(px, px).png().toFile(`public/icons/icon-${px}.png`);
await full().resize(180, 180).png().toFile("src/app/apple-icon.png");

// 안드로이드는 아이콘을 원 등 여러 모양으로 깎으므로, 그림을 80%로 줄여 가운데 안전 영역에 둔다.
const inner = await full().resize(410, 410).png().toBuffer();
await sharp(inner).extend({ top: 51, bottom: 51, left: 51, right: 51, background: { r: pink[0], g: pink[1], b: pink[2] } })
  .png().toFile("public/icons/icon-maskable-512.png");

// favicon.ico: 16·32·48px PNG를 그대로 담는 ICO 형식
// ICO 안의 PNG는 RGBA여야 Next 빌드가 읽을 수 있다.
const pngs = await Promise.all([16, 32, 48].map((px) => full().resize(px, px).ensureAlpha().png().toBuffer()));
const header = Buffer.alloc(6 + 16 * pngs.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
let offset = header.length;
pngs.forEach((png, index) => {
  const px = [16, 32, 48][index], entry = 6 + index * 16;
  header.writeUInt8(px, entry); header.writeUInt8(px, entry + 1);
  header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(png.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
  offset += png.length;
});
await writeFile("src/app/favicon.ico", Buffer.concat([header, ...pngs]));
console.log(`crop ${size}px at (${left},${top}), background rgb(${pink.join(",")})`);
