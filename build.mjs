import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ===== إعدادات =====
const SOURCE_DIR = path.join(__dirname, 'gomla');   // لا تغيّر اسم المجلد
const OUT_DIR    = path.join(__dirname, 'dist');
const SITE_TITLE = 'كتالوج الجملة';
const IMG = new Set(['.jpg','.jpeg','.png','.webp','.gif','.avif','.bmp','.svg']);
const VID = new Set(['.mp4','.webm','.mov']);

async function clean(dir){ await fs.rm(dir,{recursive:true,force:true}); await fs.mkdir(dir,{recursive:true}); }
async function copyAll(src,dst){
  const st = await fs.stat(src);
  if(st.isDirectory()){ await fs.mkdir(dst,{recursive:true}); for(const e of await fs.readdir(src)) await copyAll(path.join(src,e), path.join(dst,e));
  } else { await fs.copyFile(src,dst); }
}
async function readTree(dir, rel=''){
  const entries = await fs.readdir(dir,{withFileTypes:true});
  const folders=[], images=[], videos=[];
  for(const it of entries){
    if(it.name.startsWith('.')) continue;
    const full = path.join(dir,it.name), r = path.join(rel,it.name);
    if(it.isDirectory()){ const n = await readTree(full,r); n.name=it.name; n.rel=r; folders.push(n); }
    else {
      const ext = path.extname(it.name).toLowerCase();
      if(IMG.has(ext)) images.push(r);
      if(VID.has(ext)) videos.push(r);
    }
  }
  return {rel,folders,images,videos};
}
function firstImage(node){ if(node.images.length) return node.images[0]; for(const f of node.folders){ const x=firstImage(f); if(x) return x; } return null; }
function countMedia(node){ let c=node.images.length+node.videos.length; for(const f of node.folders) c+=countMedia(f); return c; }

function baseHtml({title,depth,content}){
  const pre = depth? '../'.repeat(depth):'';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${pre}style.css">
</head>
<body>
<header class="site-header"><div class="wrap"><h1>${title}</h1></div></header>
<main class="wrap">${content}</main>
<footer class="site-footer">© ${title} — تم التوليد تلقائيًا.</footer>
<script>
document.addEventListener('click', e=>{
  const a = e.target.closest('a.photo'); if(!a) return;
  e.preventDefault();
  let lb = document.getElementById('lb'); if(!lb){
    lb = document.createElement('div'); lb.id='lb'; lb.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;padding:14px;z-index:9999';
    const img = document.createElement('img'); img.id='lbimg'; img.style.maxWidth='95vw'; img.style.maxHeight='82vh'; img.style.borderRadius='12px';
    const cap = document.createElement('div'); cap.id='lbcap'; cap.style.color='#e5e7eb'; cap.style.fontWeight='600';
    const btn = document.createElement('button'); btn.textContent='×'; btn.style.cssText='position:absolute;top:10px;left:10px;font-size:28px;background:#fff;border:none;border-radius:999px;width:40px;height:40px;cursor:pointer';
    btn.onclick=()=>lb.remove();
    lb.append(btn,img,cap); document.body.append(lb);
  }
  document.getElementById('lbimg').src = a.href;
  document.getElementById('lbcap').textContent = a.dataset.caption || '';
});
</script>
<link rel="stylesheet" href="${pre}style.css">
</body></html>`;
}
function makeGrid(node, depth){
  const pre = depth? '../'.repeat(depth):'';
  const folders = node.folders.map(f=>{
    const cover = firstImage(f) || 'folder-cover.svg';
    const href  = `${encodeURIComponent(f.name)}/index.html`;
    const count = countMedia(f);
    return `<a class="card col-3" href="${href}">
      <img class="thumb" src="${pre}${cover}" alt="غلاف ${f.name}" loading="lazy">
      <div class="body"><h3 class="title">${f.name}</h3><div class="count">${count} ملف</div></div>
    </a>`;
  }).join('');
  const grid = `<div class="grid">${folders}</div>`;
  const photos = node.images.map(src=>`<a class="photo" href="${pre}${src}" data-caption="${path.basename(src)}"><img src="${pre}${src}" alt=""></a>`).join('');
  const videos = node.videos.map(src=>`<div class="photo"><video src="${pre}${src}" controls></video></div>`).join('');
  const photoGrid = (photos||videos)? `<div class="photo-grid">${photos}${videos}</div>`:'';
  return grid + photoGrid;
}
async function writeNode(node, parts=[]){
  const depth = parts.length;
  const outDir = path.join(OUT_DIR, ...parts);
  await fs.mkdir(outDir, {recursive:true});
  const content = makeGrid(node, depth);
  const html = baseHtml({title:SITE_TITLE, depth, content});
  await fs.writeFile(path.join(outDir,'index.html'), html, 'utf8');
  for(const f of node.folders) await writeNode(f, parts.concat([f.name]));
}
async function ensureAssets(){
  const css = `:root{--bg:#f6f7fb;--card:#fff;--text:#0f172a;--muted:#64748b;--shadow:0 12px 24px rgba(2,6,23,.08)}
*{box-sizing:border-box}html,body{height:100%}body{margin:0;font-family:'Cairo',system-ui;background:var(--bg);color:var(--text)}
.wrap{width:min(1100px,92%);margin-inline:auto}
.site-header{background:linear-gradient(135deg,#7c3aed,#6366f1);color:#fff;padding:18px 0;box-shadow:var(--shadow)}
.site-header h1{margin:0;font-weight:800;font-size:26px}
.grid{display:grid;grid-template-columns:repeat(12,1fr);gap:14px;margin:22px 0}
.card{background:var(--card);border-radius:16px;box-shadow:var(--shadow);overflow:hidden;display:flex;flex-direction:column}
.card .thumb{aspect-ratio:1.4/1;background:#e5e7eb;display:block;width:100%;object-fit:cover}
.card .body{padding:12px 14px}.card .title{margin:0;font-weight:800}.card .count{color:var(--muted);font-weight:600;font-size:14px}
.photo-grid{columns:4 240px;column-gap:12px;margin:22px 0}
.photo{break-inside:avoid;margin:0 0 12px;position:relative}
.photo img, .photo video{width:100%;display:block;border-radius:12px;box-shadow:0 6px 14px rgba(2,6,23,.08)}
.site-footer{text-align:center;color:var(--muted);font-weight:600;padding:26px 0 40px}`;
  await fs.writeFile(path.join(OUT_DIR,'style.css'), css, 'utf8');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#94a3b8" d="M10 4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6c0-1.1.9-2 2-2h6z"/></svg>`;
  await fs.writeFile(path.join(OUT_DIR,'folder-cover.svg'), svg, 'utf8');
}

async function main(){
  try{ await fs.access(path.join(__dirname, 'gomla')); } catch{ console.error(`❌ لم يتم العثور على المجلد: gomla`); process.exit(1); }
  await clean(OUT_DIR);
  await ensureAssets();
  await copyAll(path.join(__dirname, 'gomla'), path.join(OUT_DIR,'gomla'));
  const tree = await readTree(path.join(__dirname, 'gomla'), 'gomla');
  await writeNode(tree, []);
  console.log('✅ تم إنشاء الموقع في مجلد dist/ — استخدمه للنشر');
}
main().catch(e=>{ console.error(e); process.exit(1); });
