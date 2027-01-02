// 달력을 A4에 실제 크기(mm)로 늘어놓은 PDF를 만든다. 라이브러리 없이 PDF 형식을 직접 쓴다.
// 브라우저 인쇄를 쓰지 않는 이유: 여백과 배율 설정에 따라 크기가 달라져 6cm가 6cm로 안 나온다.

const MM = 72 / 25.4;              // PDF의 길이 단위는 1/72인치
const A4 = [210, 297];

// images: [{ jpeg: Uint8Array, px }], order: 몇 번째 그림을 순서대로 놓을지, side: 한 변(mm)
function makePdf(images, order, side) {
  const gap = 4, margin = 8;
  const cols = Math.floor((A4[0] - margin * 2 + gap) / (side + gap));
  const rows = Math.floor((A4[1] - margin * 2 + gap) / (side + gap));
  const perPage = cols * rows;
  const pages = [];
  for (let i = 0; i < order.length; i += perPage) pages.push(order.slice(i, i + perPage));

  const encoder = new TextEncoder(), chunks = [], offsets = [];
  let length = 0;
  const write = part => { const b = typeof part === "string" ? encoder.encode(part) : part; chunks.push(b); length += b.length; };
  const object = (id, ...parts) => { offsets[id] = length; write(`${id} 0 obj\n`); parts.forEach(write); write("\nendobj\n"); };

  const pageId = i => 3 + images.length + i * 2;
  write("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");   // 인쇄할 때 자동 축소 끄기
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => pageId(i) + " 0 R").join(" ")}] >>`);
  images.forEach((m, i) => object(3 + i,
    `<< /Type /XObject /Subtype /Image /Width ${m.px} /Height ${m.px} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.jpeg.length} >>\nstream\n`,
    m.jpeg, "\nendstream"));
  const resources = images.map((_, i) => `/I${i} ${3 + i} 0 R`).join(" ");
  pages.forEach((list, p) => {
    const startX = (A4[0] - (cols * (side + gap) - gap)) / 2;
    const content = list.map((image, i) => {
      const x = (startX + (i % cols) * (side + gap)) * MM;
      const y = (A4[1] - margin - side - Math.floor(i / cols) * (side + gap)) * MM;
      const s = side * MM;
      // 그림을 놓고, 가위로 자를 얇은 회색 선을 두른다
      return `q ${s.toFixed(3)} 0 0 ${s.toFixed(3)} ${x.toFixed(3)} ${y.toFixed(3)} cm /I${image} Do Q\n`
        + `0.7 G 0.3 w ${x.toFixed(3)} ${y.toFixed(3)} ${s.toFixed(3)} ${s.toFixed(3)} re S\n`;
    }).join("");
    const id = pageId(p);
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(A4[0] * MM).toFixed(2)} ${(A4[1] * MM).toFixed(2)}] /Resources << /XObject << ${resources} >> >> /Contents ${id + 1} 0 R >>`);
    object(id + 1, `<< /Length ${content.length} >>\nstream\n`, content, "endstream");
  });
  const start = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) write(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
  return { blob: new Blob(chunks, { type: "application/pdf" }), perPage };
}
