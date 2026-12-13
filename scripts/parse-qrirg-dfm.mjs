import fs from 'node:fs';

const path = String.raw`C:\Users\lemsa\Documents\wilaya\paie\Paie_old\paie_sources\QRIRG_pas.dfm`;
const data = fs.readFileSync(path).toString('latin1');
const blocks = data.split(/\r?\n(?=object )/);
for (const block of blocks) {
  const nameM = block.match(/^object (\w+): (\w+)/);
  if (!nameM) continue;
  const [, name, typ] = nameM;
  if (!/QR(Image|Label|DBText|Expr|Memo)/.test(typ)) continue;
  const left = block.match(/Left = (\d+)/)?.[1];
  const top = block.match(/Top = (\d+)/)?.[1];
  const width = block.match(/Width = (\d+)/)?.[1];
  const height = block.match(/Height = (\d+)/)?.[1];
  const cap = block.match(/Caption = '([^']*)'/)?.[1];
  const exp = block.match(/Expression = '([^']*)'/)?.[1];
  const pic = /impots|Picture/i.test(block);
  if (left && top) {
    console.log(
      JSON.stringify({ name, typ, left: +left, top: +top, width: width ? +width : null, height: height ? +height : null, cap, exp, pic }),
    );
  }
}
