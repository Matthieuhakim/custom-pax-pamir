/* Print sheet: 9 cards per page at real size (63 x 88 mm) with cut marks,
 * optionally followed by a mirrored page of card backs for duplex printing. */
import { A, getImg } from './assets';
import { cardCanvas } from './draw';
import { H, W, type Card } from './model';

export type Paper = 'a4' | 'letter';

export async function buildPdf(list: Card[], paper: Paper, backs: boolean): Promise<Blob> {
  const { jsPDF } = await import('jspdf'); // loaded only when a sheet is printed
  const pdf = new jsPDF({ unit: 'mm', format: paper });
  const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
  const cw = 63, ch = 88, mx = (pw - cw * 3) / 2, my = (ph - ch * 3) / 2;
  let back: string | null = null;
  if (backs) {
    const b = await getImg(`${A}back.jpg`);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    if (b) c.getContext('2d')!.drawImage(b, 0, 0, W, H);
    back = c.toDataURL('image/jpeg', 0.92);
  }
  const marks = () => {
    pdf.setLineWidth(0.2);
    pdf.setDrawColor(60);
    for (let j = 0; j <= 3; j++) {
      const gx = mx + j * cw, gy = my + j * ch;
      pdf.line(gx, my - 6, gx, my - 1);
      pdf.line(gx, my + 3 * ch + 1, gx, my + 3 * ch + 6);
      pdf.line(mx - 6, gy, mx - 1, gy);
      pdf.line(mx + 3 * cw + 1, gy, mx + 3 * cw + 6, gy);
    }
  };
  for (let p = 0; p * 9 < list.length; p++) {
    if (p) pdf.addPage();
    const page = list.slice(p * 9, p * 9 + 9);
    for (let k = 0; k < page.length; k++) {
      const c = await cardCanvas(page[k], false);
      pdf.addImage(c.toDataURL('image/jpeg', 0.93), 'JPEG', mx + (k % 3) * cw, my + Math.floor(k / 3) * ch, cw, ch);
    }
    marks();
    if (back) {
      pdf.addPage();
      // mirrored columns so each back lands behind its front when flipped on the long edge
      for (let k = 0; k < page.length; k++) pdf.addImage(back, 'JPEG', mx + (2 - (k % 3)) * cw, my + Math.floor(k / 3) * ch, cw, ch, 'back');
      marks();
    }
  }
  return pdf.output('blob');
}
